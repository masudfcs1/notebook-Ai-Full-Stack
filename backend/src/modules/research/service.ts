import { Prisma } from '@prisma/client';
import { prisma } from '@/database';
import { env } from '@/config';
import { AppError } from '@/helpers/error.helper';
import { assertNotebookAccess, notifyUser, parseIdOrUuid } from '@/shared/notebook-access';
import { aiProviderService } from '@/shared/ai-provider.service';
import { getUserAiKeys } from '@/modules/preferences';

export interface ResearchSource {
  title: string;
  url: string;
  snippet: string;
  domain: string;
  sourceProvider: string;
}

export class ResearchService {
  private async fetchLiveSources(
    query: string,
    focus: string,
    tavilyKey?: string
  ): Promise<ResearchSource[]> {
    const sources: ResearchSource[] = [];
    const seenUrls = new Set<string>();

    const pushSource = (src: ResearchSource) => {
      if (!src.url || seenUrls.has(src.url)) return;
      seenUrls.add(src.url);
      sources.push(src);
    };

    // 1. Tavily Search API if configured
    if (tavilyKey) {
      try {
        const res = await fetch('https://api.tavily.com/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            api_key: tavilyKey,
            query,
            search_depth: 'advanced',
            max_results: 8,
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            results?: Array<{ title?: string; url?: string; content?: string }>;
          };
          for (const item of json.results ?? []) {
            if (item.url && item.title) {
              pushSource({
                title: item.title,
                url: item.url,
                snippet: (item.content ?? '').slice(0, 400),
                domain: new URL(item.url).hostname,
                sourceProvider: 'Tavily Web',
              });
            }
          }
        }
      } catch {
        // Continue to free public search APIs
      }
    }

    // 2. Wikipedia Search & Extract API (real live HTTP)
    if (sources.length < 6) {
      try {
        const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
          query
        )}&utf8=&format=json&srlimit=4`;
        const res = await fetch(wikiUrl, {
          headers: { 'User-Agent': 'InkfolioResearchBot/1.0' },
        });
        if (res.ok) {
          const json = (await res.json()) as {
            query?: {
              search?: Array<{ title: string; snippet: string; pageid: number }>;
            };
          };
          for (const item of json.query?.search ?? []) {
            const cleanSnippet = item.snippet.replace(/<[^>]+>/g, '').trim();
            const articleUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(
              item.title.replace(/\s+/g, '_')
            )}`;
            pushSource({
              title: `${item.title} — Wikipedia`,
              url: articleUrl,
              snippet: cleanSnippet,
              domain: 'en.wikipedia.org',
              sourceProvider: 'Wikipedia',
            });
          }
        }
      } catch {
        // Ignore network errors cleanly
      }
    }

    // 3. OpenAlex Academic Literature API (great for academic/research queries)
    if (focus === 'academic' || sources.length < 6) {
      try {
        const oaUrl = `https://api.openalex.org/works?search=${encodeURIComponent(
          query
        )}&per-page=4&select=id,title,publication_year,primary_location,doi`;
        const res = await fetch(oaUrl, {
          headers: { 'User-Agent': 'InkfolioResearchBot/1.0 (mailto:research@inkfolio.app)' },
        });
        if (res.ok) {
          const json = (await res.json()) as {
            results?: Array<{
              id: string;
              title?: string;
              publication_year?: number;
              doi?: string;
              primary_location?: { source?: { display_name?: string } };
            }>;
          };
          for (const work of json.results ?? []) {
            const url = work.doi ?? work.id;
            if (url && work.title) {
              pushSource({
                title: work.title,
                url,
                snippet: `Published ${work.publication_year ?? 'N/A'}${
                  work.primary_location?.source?.display_name
                    ? ` in ${work.primary_location.source.display_name}`
                    : ''
                }.`,
                domain: new URL(url).hostname,
                sourceProvider: 'OpenAlex',
              });
            }
          }
        }
      } catch {
        // Ignore
      }
    }

    // 4. DuckDuckGo Instant Answer API
    if (sources.length < 6) {
      try {
        const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(
          query
        )}&format=json&no_html=1&skip_disambig=1`;
        const res = await fetch(ddgUrl);
        if (res.ok) {
          const json = (await res.json()) as {
            Heading?: string;
            AbstractText?: string;
            AbstractURL?: string;
            RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
          };
          if (json.AbstractURL && json.AbstractText) {
            pushSource({
              title: json.Heading || query,
              url: json.AbstractURL,
              snippet: json.AbstractText.slice(0, 400),
              domain: new URL(json.AbstractURL).hostname,
              sourceProvider: 'DuckDuckGo',
            });
          }
          for (const topic of (json.RelatedTopics ?? []).slice(0, 3)) {
            if (topic.FirstURL && topic.Text) {
              pushSource({
                title: topic.Text.split(' - ')[0]?.slice(0, 100) || topic.FirstURL,
                url: topic.FirstURL,
                snippet: topic.Text.slice(0, 300),
                domain: new URL(topic.FirstURL).hostname,
                sourceProvider: 'DuckDuckGo',
              });
            }
          }
        }
      } catch {
        // Ignore
      }
    }

    return sources;
  }

  async list(userId: number, notebookId?: string) {
    return prisma.researchSession.findMany({
      where: {
        userId,
        ...(notebookId ? { notebookId: Number(notebookId) } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getById(userId: number, idOrUuid: string) {
    const where = parseIdOrUuid(idOrUuid);
    const session = await prisma.researchSession.findFirst({ where: { ...where, userId } });
    if (!session) throw AppError.notFound('Research session not found');
    return session;
  }

  async start(userId: number, data: { query: string; notebookId?: number | null; focus: string }) {
    if (data.notebookId) {
      await assertNotebookAccess(data.notebookId, userId, 'VIEWER');
    }

    const userKeys = await getUserAiKeys(userId);
    const tavilyKey = userKeys.tavilyApiKey ?? env.TAVILY_API_KEY;

    const plan = [
      { step: 1, label: 'Define research scope and key search terms', status: 'done' },
      {
        step: 2,
        label: `Query live web & scholarly sources (${data.focus})`,
        status: 'done',
      },
      { step: 3, label: 'Extract verifiable citations and synthesize findings', status: 'done' },
    ];

    const sources = await this.fetchLiveSources(data.query, data.focus, tavilyKey);

    const contextText = sources
      .map((s, idx) => `[${idx + 1}] ${s.title} (${s.url})\n${s.snippet}`)
      .join('\n\n');

    let summary = '';
    if (sources.length === 0) {
      summary =
        'No external web sources could be reached for this query. Check internet connectivity or configure TAVILY_API_KEY in Settings → Connected Services.';
    } else {
      const aiResult = await aiProviderService.generateText({
        systemPrompt:
          'You are Inkfolio Research Agent (like Perplexity). Synthesize a thorough, well-structured research report strictly using the numbered live sources provided. Cite sources inline as [1], [2], etc. Never invent URLs or facts not backed by sources.',
        messages: [
          {
            role: 'user',
            content: `Research Topic (${data.focus}): ${data.query}\n\nSynthesize key findings, comparisons, and practical takeaways with inline [n] citations.`,
          },
        ],
        contextText,
        userKeys,
      });
      summary = aiResult.content;
    }

    const session = await prisma.researchSession.create({
      data: {
        userId,
        notebookId: data.notebookId ?? null,
        query: data.query,
        plan: plan as unknown as Prisma.InputJsonValue,
        summary,
        sources: sources as unknown as Prisma.InputJsonValue,
        followUps: [] as Prisma.InputJsonValue,
        status: sources.length > 0 ? 'COMPLETED' : 'FAILED',
        ...(sources.length === 0
          ? { errorMessage: 'No live sources returned from search providers' }
          : {}),
      },
    });

    await notifyUser({
      userId,
      type: 'research.completed',
      title: 'Research report ready',
      message: `Completed research for "${data.query}" with ${sources.length} cited sources.`,
      link: `/research`,
      metadata: { researchId: session.id },
    });

    return session;
  }

  async followUp(userId: number, idOrUuid: string, question: string) {
    const session = await this.getById(userId, idOrUuid);
    const userKeys = await getUserAiKeys(userId);
    const sources = Array.isArray(session.sources)
      ? (session.sources as unknown as ResearchSource[])
      : [];
    const contextText = [
      `Original Query: ${session.query}`,
      `Prior Summary:\n${session.summary ?? ''}`,
      ...sources.map((s, i) => `[${i + 1}] ${s.title} (${s.url}): ${s.snippet}`),
    ].join('\n\n');

    const aiResult = await aiProviderService.generateText({
      systemPrompt:
        'Answer the follow-up research question grounded in the collected sources [1], [2], etc. Do not invent citations.',
      messages: [{ role: 'user', content: question }],
      contextText,
      userKeys,
    });

    const existingFollowUps = Array.isArray(session.followUps)
      ? (session.followUps as Array<Record<string, unknown>>)
      : [];

    const updatedFollowUps = [
      ...existingFollowUps,
      {
        question,
        answer: aiResult.content,
        createdAt: new Date().toISOString(),
      },
    ];

    return prisma.researchSession.update({
      where: { id: session.id },
      data: {
        followUps: updatedFollowUps as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async remove(userId: number, idOrUuid: string) {
    const session = await this.getById(userId, idOrUuid);
    await prisma.researchSession.delete({ where: { id: session.id } });
  }
}

export const researchService = new ResearchService();
