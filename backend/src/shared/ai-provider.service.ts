import { env } from '@/config';

export interface AiCitation {
  sourceType: 'page' | 'document' | 'voice_note' | 'web';
  sourceId?: number | string;
  title: string;
  excerpt: string;
  pageNumber?: number;
  url?: string;
}

export interface AiGenerationResult {
  content: string;
  provider: 'openai' | 'gemini' | 'local-extractive';
  model: string;
  citations: AiCitation[];
}

export interface ChatTurn {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface OpenAiChoiceResponse {
  choices?: Array<{ message?: { content?: string } }>;
}

interface GeminiCandidateResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
}

const STOP_WORDS = new Set([
  'the',
  'is',
  'at',
  'which',
  'on',
  'a',
  'an',
  'and',
  'or',
  'for',
  'to',
  'of',
  'in',
  'with',
  'by',
  'from',
  'as',
  'that',
  'this',
  'it',
  'be',
  'are',
  'was',
  'were',
  'been',
  'have',
  'has',
  'had',
  'do',
  'does',
  'did',
  'will',
  'would',
  'can',
  'could',
  'should',
  'what',
  'how',
  'why',
  'when',
  'where',
  'who',
  'about',
  'into',
  'than',
  'then',
  'but',
  'not',
  'my',
  'your',
  'our',
]);

export const extractKeywords = (text: string): string[] => {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, ' ')
        .split(/\s+/)
        .filter((word) => word.length > 2 && !STOP_WORDS.has(word))
    )
  );
};

export const scoreAndRankSentences = (text: string, query: string, maxSentences = 6): string[] => {
  const sentences = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 20);

  if (sentences.length === 0) return [];

  const queryKeywords = extractKeywords(query);
  const scored = sentences.map((sentence, index) => {
    const lower = sentence.toLowerCase();
    let score = 0;
    for (const kw of queryKeywords) {
      if (lower.includes(kw)) score += 3;
    }
    if (/^(#|definition|note|important|key|summary|action|todo|\d+\.)/i.test(sentence)) {
      score += 1.5;
    }
    // Slight preference for earlier framing sentences when query is generic
    if (queryKeywords.length === 0) {
      score += Math.max(0, 2 - index * 0.1);
    }
    return { sentence, score, index };
  });

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored
    .slice(0, maxSentences)
    .sort((a, b) => a.index - b.index)
    .map((item) => item.sentence);
};

export const extractPlainTextFromTiptap = (node: unknown): string => {
  if (!node || typeof node !== 'object') return '';
  const record = node as { text?: unknown; content?: unknown; type?: unknown };
  const parts: string[] = [];
  if (typeof record.text === 'string') {
    parts.push(record.text);
  }
  if (Array.isArray(record.content)) {
    for (const child of record.content) {
      const childText = extractPlainTextFromTiptap(child);
      if (childText) parts.push(childText);
    }
  }
  const separator = record.type === 'paragraph' || record.type === 'heading' ? '\n' : ' ';
  return parts
    .join(separator)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

export class AiProviderService {
  hasLlmKey(userKeys?: { openaiApiKey?: string; geminiApiKey?: string }): boolean {
    return Boolean(
      userKeys?.openaiApiKey || env.OPENAI_API_KEY || userKeys?.geminiApiKey || env.GEMINI_API_KEY
    );
  }

  async generateText(params: {
    systemPrompt: string;
    messages: ChatTurn[];
    contextText?: string;
    citations?: AiCitation[];
    userKeys?: { openaiApiKey?: string; geminiApiKey?: string };
    imageBase64DataUrl?: string;
  }): Promise<AiGenerationResult> {
    const openaiKey = params.userKeys?.openaiApiKey ?? env.OPENAI_API_KEY;
    const geminiKey = params.userKeys?.geminiApiKey ?? env.GEMINI_API_KEY;

    if (openaiKey) {
      const baseUrl = (env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/+$/, '');
      const apiMessages = [
        { role: 'system', content: params.systemPrompt },
        ...(params.contextText
          ? [
              {
                role: 'system',
                content: `Workspace Grounding Context:\n${params.contextText.slice(0, 24000)}`,
              },
            ]
          : []),
        ...params.messages.map((m, idx) => {
          if (
            idx === params.messages.length - 1 &&
            m.role === 'user' &&
            params.imageBase64DataUrl
          ) {
            return {
              role: 'user',
              content: [
                { type: 'text', text: m.content },
                { type: 'image_url', image_url: { url: params.imageBase64DataUrl } },
              ],
            };
          }
          return { role: m.role, content: m.content };
        }),
      ];

      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: env.OPENAI_MODEL,
          messages: apiMessages,
          temperature: 0.4,
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`OpenAI API error (${response.status}): ${errBody.slice(0, 200)}`);
      }

      const json = (await response.json()) as OpenAiChoiceResponse;
      const content = json.choices?.[0]?.message?.content?.trim();
      if (content) {
        return {
          content,
          provider: 'openai',
          model: env.OPENAI_MODEL,
          citations: params.citations ?? [],
        };
      }
    }

    if (geminiKey) {
      const promptParts: Array<Record<string, unknown>> = [
        {
          text: [
            params.systemPrompt,
            params.contextText ? `Context:\n${params.contextText.slice(0, 24000)}` : '',
            ...params.messages.map((m) => `${m.role.toUpperCase()}: ${m.content}`),
          ]
            .filter(Boolean)
            .join('\n\n'),
        },
      ];

      if (params.imageBase64DataUrl) {
        const match = /^data:([^;]+);base64,(.+)$/.exec(params.imageBase64DataUrl);
        if (match) {
          promptParts.push({
            inlineData: { mimeType: match[1], data: match[2] },
          });
        }
      }

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: promptParts }],
          }),
        }
      );

      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`Gemini API error (${response.status}): ${errBody.slice(0, 200)}`);
      }

      const json = (await response.json()) as GeminiCandidateResponse;
      const content = json.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim();
      if (content) {
        return {
          content,
          provider: 'gemini',
          model: env.GEMINI_MODEL,
          citations: params.citations ?? [],
        };
      }
    }

    // Deterministic extractive synthesis grounded strictly in real retrieved workspace context
    const lastUserMessage =
      [...params.messages].reverse().find((m) => m.role === 'user')?.content ?? '';
    const sourceText = params.contextText?.trim() ?? '';
    if (!sourceText) {
      return {
        provider: 'local-extractive',
        model: 'inkfolio-extractive-v1',
        citations: [],
        content:
          'No external LLM key (OPENAI_API_KEY / GEMINI_API_KEY) is configured and no matching notebook or document text was found for this prompt. Add notes or upload a PDF to analyze locally, or configure an LLM API key in backend .env or Settings → Connected Services for open-ended generative responses.',
      };
    }

    const ranked = scoreAndRankSentences(sourceText, lastUserMessage, 6);
    const bulletSummary =
      ranked.length > 0
        ? ranked.map((line) => `- ${line}`).join('\n')
        : `- ${sourceText.slice(0, 500)}`;

    return {
      provider: 'local-extractive',
      model: 'inkfolio-extractive-v1',
      citations: params.citations ?? [],
      content: [
        '**Grounded Extractive Analysis** *(derived directly from your workspace content)*:',
        '',
        bulletSummary,
        '',
        '_Tip: Configure `OPENAI_API_KEY` or `GEMINI_API_KEY` in Settings → Connected Services or backend `.env` to enable full generative reasoning._',
      ].join('\n'),
    };
  }
}

export const aiProviderService = new AiProviderService();
