'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  BookPlus,
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '@/services/api';
import { cn, formatRelativeDate } from '@/lib/utils';
import { AiCitation, Notebook, ResearchSession } from '@/types/inkfolio';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge, Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

function ResearchInner() {
  const params = useSearchParams();
  const [mode, setMode] = useState<'web' | 'knowledge'>('web');
  const [sessions, setSessions] = useState<ResearchSession[]>([]);
  const [active, setActive] = useState<ResearchSession | null>(null);
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);

  // Web research form
  const [query, setQuery] = useState('');
  const [focus, setFocus] = useState<'general' | 'academic' | 'comparison' | 'trends' | 'tutorial'>(
    'general'
  );
  const [targetNotebookId, setTargetNotebookId] = useState<string>('');
  const [researching, setResearching] = useState(false);
  const [followUpQ, setFollowUpQ] = useState('');

  // Knowledge Assistant state
  const [knowledgeQ, setKnowledgeQ] = useState('');
  const [knowledgeLoading, setKnowledgeLoading] = useState(false);
  const [knowledgeRes, setKnowledgeRes] = useState<{
    answer: string;
    retrievedCount: number;
    citations: AiCitation[];
  } | null>(null);

  useEffect(() => {
    Promise.all([
      api.get<ResearchSession[]>('/research'),
      api.get<Notebook[]>('/notebooks?view=all&limit=50'),
    ])
      .then(([rRes, nbRes]) => {
        setSessions(rRes.data);
        setNotebooks(nbRes.data);
        if (nbRes.data.length > 0) setTargetNotebookId(String(nbRes.data[0].id));
        const reqId = params.get('id');
        if (reqId) {
          const found = rRes.data.find((s) => s.id === Number(reqId));
          if (found) setActive(found);
        } else if (rRes.data.length > 0) {
          setActive(rRes.data[0]);
        }
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setResearching(true);
    try {
      const res = await api.post<ResearchSession>('/research', {
        query: query.trim(),
        focus,
        notebookId: targetNotebookId ? Number(targetNotebookId) : null,
      });
      setSessions((prev) => [res.data, ...prev]);
      setActive(res.data);
      setQuery('');
      toast.success('Research complete with cited sources');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Research failed');
    } finally {
      setResearching(false);
    }
  };

  const askFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !followUpQ.trim()) return;
    setResearching(true);
    try {
      const res = await api.post<ResearchSession>(`/research/${active.id}/follow-up`, {
        question: followUpQ.trim(),
      });
      setActive(res.data);
      setSessions((prev) => prev.map((s) => (s.id === res.data.id ? res.data : s)));
      setFollowUpQ('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Follow-up failed');
    } finally {
      setResearching(false);
    }
  };

  const insertResearchToNotebook = async () => {
    if (!active || !targetNotebookId) {
      toast.error('Select a target notebook first');
      return;
    }
    const sourcesMd = active.sources
      .map((s, idx) => `[${idx + 1}] ${s.title} — ${s.url}`)
      .join('\n');
    const fullText = `${active.summary || ''}\n\nSources:\n${sourcesMd}`;
    const blocks = fullText
      .split('\n')
      .filter(Boolean)
      .map((line) => ({ type: 'paragraph', content: [{ type: 'text', text: line }] }));

    await api.post(`/pages/notebooks/${targetNotebookId}`, {
      title: `Research: ${active.query.slice(0, 50)}`,
      richTextContent: { type: 'doc', content: blocks },
    });
    toast.success('Research & citations inserted into notebook!');
  };

  const exportMarkdown = () => {
    if (!active) return;
    const md = [
      `# ${active.query}`,
      '',
      active.summary || '',
      '',
      '## Citations & Sources',
      ...active.sources.map((s, i) => `${i + 1}. [${s.title}](${s.url}) — ${s.snippet}`),
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `research-${active.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runKnowledgeQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!knowledgeQ.trim()) return;
    setKnowledgeLoading(true);
    try {
      const res = await api.post<{
        answer: string;
        retrievedCount: number;
        citations: AiCitation[];
      }>('/ai/knowledge-query', { query: knowledgeQ.trim() });
      setKnowledgeRes(res.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Knowledge search failed');
    } finally {
      setKnowledgeLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-serif text-2xl font-semibold">AI Research & Knowledge Hub</h1>
            <p className="text-sm text-muted-foreground">
              Run live cited web research or query across your entire notebook collection.
            </p>
          </div>
          <Tabs value={mode} onValueChange={(v: string) => setMode(v as typeof mode)}>
            <TabsList>
              <TabsTrigger value="web">
                <Globe className="h-3.5 w-3.5" /> Live Web Research
              </TabsTrigger>
              <TabsTrigger value="knowledge">
                <Sparkles className="h-3.5 w-3.5" /> Ask My Notebooks
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {mode === 'web' ? (
          <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
            {/* History */}
            <Card className="h-[74vh] flex flex-col p-3 space-y-2">
              <p className="text-xs font-semibold text-muted-foreground px-1">
                Research History ({sessions.length})
              </p>
              <div className="flex-1 overflow-y-auto space-y-1.5">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => setActive(s)}
                    className={cn(
                      'group flex cursor-pointer items-start justify-between gap-2 rounded-xl border p-2.5 text-xs',
                      active?.id === s.id ? 'border-primary bg-primary/5' : 'border-border hover:bg-accent'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 font-medium">{s.query}</p>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {s.sources.length} sources • {formatRelativeDate(s.createdAt)}
                      </p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void api.delete(`/research/${s.id}`).then(() => {
                          setSessions((prev) => prev.filter((x) => x.id !== s.id));
                          if (active?.id === s.id) setActive(null);
                        });
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </Card>

            {/* Research Workspace */}
            <div className="space-y-4">
              <Card className="p-4">
                <form onSubmit={(e) => void startResearch(e)} className="flex flex-wrap gap-2">
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Ask a research question (e.g., Compare vector databases for RAG in 2026)..."
                    className="flex-1 min-w-[240px]"
                    required
                  />
                  <select
                    value={focus}
                    onChange={(e) => setFocus(e.target.value as typeof focus)}
                    className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs font-medium"
                  >
                    <option value="general">General Web</option>
                    <option value="academic">Academic & Papers</option>
                    <option value="comparison">Compare Tech/Products</option>
                    <option value="trends">Industry Trends</option>
                    <option value="tutorial">Tutorials & Guides</option>
                  </select>
                  <Button type="submit" disabled={researching}>
                    {researching ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Researching...
                      </>
                    ) : (
                      <>
                        <Globe className="h-4 w-4" /> Research
                      </>
                    )}
                  </Button>
                </form>
              </Card>

              {active ? (
                <Card className="p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                    <div>
                      <h2 className="font-serif text-xl font-semibold">{active.query}</h2>
                      <div className="mt-1 flex flex-wrap gap-2">
                        {active.plan?.map((step) => (
                          <span
                            key={step.step}
                            className="inline-flex items-center gap-1 text-[11px] text-emerald-600"
                          >
                            <CheckCircle2 className="h-3 w-3" /> {step.label}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={targetNotebookId}
                        onChange={(e) => setTargetNotebookId(e.target.value)}
                        className="h-8 rounded-lg border border-input bg-card px-2 text-xs"
                      >
                        {notebooks.map((nb) => (
                          <option key={nb.id} value={nb.id}>
                            {nb.title}
                          </option>
                        ))}
                      </select>
                      <Button size="sm" variant="outline" onClick={() => void insertResearchToNotebook()}>
                        <BookPlus className="h-3.5 w-3.5" /> Save to Notebook
                      </Button>
                      <Button size="sm" variant="outline" onClick={exportMarkdown}>
                        <Download className="h-3.5 w-3.5" /> Export MD
                      </Button>
                    </div>
                  </div>

                  {/* Verified Live Sources */}
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Cited Sources ({active.sources.length})
                    </p>
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {active.sources.map((src, i) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="group rounded-xl border border-border bg-muted/30 p-3 text-xs hover:border-primary/40 hover:bg-accent"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <Badge variant="secondary" className="text-[10px]">
                              [{i + 1}] {src.domain}
                            </Badge>
                            <ExternalLink className="h-3 w-3 text-muted-foreground group-hover:text-primary" />
                          </div>
                          <p className="mt-1.5 line-clamp-2 font-semibold">{src.title}</p>
                          <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">
                            {src.snippet}
                          </p>
                        </a>
                      ))}
                    </div>
                  </div>

                  {/* Synthesis */}
                  <div className="rounded-xl border border-border bg-card p-4 text-sm leading-relaxed whitespace-pre-wrap">
                    {active.summary}
                  </div>

                  {/* Follow-ups */}
                  {active.followUps?.map((fu, idx) => (
                    <div key={idx} className="rounded-xl border border-border bg-muted/30 p-4 space-y-2 text-sm">
                      <p className="font-semibold text-primary">Follow-up: {fu.question}</p>
                      <p className="whitespace-pre-wrap">{fu.answer}</p>
                    </div>
                  ))}

                  <form onSubmit={(e) => void askFollowUp(e)} className="flex gap-2">
                    <Input
                      value={followUpQ}
                      onChange={(e) => setFollowUpQ(e.target.value)}
                      placeholder="Ask a follow-up question grounded in these sources..."
                    />
                    <Button type="submit" disabled={researching || !followUpQ.trim()}>
                      <Send className="h-4 w-4" />
                    </Button>
                  </form>
                </Card>
              ) : (
                <Card className="p-12 text-center text-sm text-muted-foreground">
                  Enter any topic above to launch live web research with verified citations.
                </Card>
              )}
            </div>
          </div>
        ) : (
          /* CROSS-NOTEBOOK KNOWLEDGE ASSISTANT */
          <Card className="p-6 space-y-5">
            <form onSubmit={(e) => void runKnowledgeQuery(e)} className="flex gap-2">
              <Input
                value={knowledgeQ}
                onChange={(e) => setKnowledgeQ(e.target.value)}
                placeholder="Ask across all your notebooks & PDFs (e.g., What did I write about neural networks?)..."
                className="flex-1"
                required
              />
              <Button type="submit" disabled={knowledgeLoading}>
                {knowledgeLoading ? 'Searching...' : 'Ask Knowledge Base'}
              </Button>
            </form>

            {knowledgeRes && (
              <div className="space-y-4">
                <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm whitespace-pre-wrap leading-relaxed">
                  {knowledgeRes.answer}
                </div>
                {knowledgeRes.citations.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Retrieved Passages ({knowledgeRes.retrievedCount})
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {knowledgeRes.citations.map((c, idx) => (
                        <div key={idx} className="rounded-xl border border-border p-3 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold">{c.title}</span>
                            <Badge variant="outline">{c.sourceType}</Badge>
                          </div>
                          <p className="text-muted-foreground line-clamp-3">{c.excerpt}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>
        )}
      </div>
    </AppShell>
  );
}

export default function ResearchPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Loading research hub...</div>}>
      <ResearchInner />
    </Suspense>
  );
}
