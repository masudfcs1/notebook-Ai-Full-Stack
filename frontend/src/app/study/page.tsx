'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { toast } from 'sonner';
import {
  Brain,
  CheckCircle2,
  Download,
  GitBranch,
  GraduationCap,
  HelpCircle,
  Minimize2,
  Network,
  Plus,
  RotateCw,
  Sparkles,
  Star,
  Trash2,
  XCircle,
} from 'lucide-react';
import { api } from '@/services/api';
import { cn } from '@/lib/utils';
import { FlashcardDeck, MindMap, Notebook, Quiz } from '@/types/inkfolio';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge, Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

function StudyInner() {
  const [tab, setTab] = useState<'flashcards' | 'quizzes' | 'mindmaps' | 'graph'>('flashcards');
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [selectedNbId, setSelectedNbId] = useState<string>('');

  // Flashcards
  const [decks, setDecks] = useState<FlashcardDeck[]>([]);
  const [activeDeck, setActiveDeck] = useState<FlashcardDeck | null>(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Quizzes
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [quizResult, setQuizResult] = useState<{
    score: number;
    totalQuestions: number;
    results: Array<{
      questionId: string;
      userAnswer: string;
      correctAnswer: string;
      isCorrect: boolean;
      explanation: string;
    }>;
  } | null>(null);

  // Mind Maps & Knowledge Graph
  const [mindMaps, setMindMaps] = useState<MindMap[]>([]);
  const [activeMap, setActiveMap] = useState<MindMap | null>(null);
  const [newNodeLabel, setNewNodeLabel] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [graph, setGraph] = useState<{
    nodes: Array<{ id: string; type: string; label: string }>;
    edges: Array<{ source: string; target: string; label: string }>;
  }>({ nodes: [], edges: [] });

  const loadAll = async () => {
    try {
      const [nbRes, deckRes, quizRes, mmRes, gRes] = await Promise.all([
        api.get<Notebook[]>('/notebooks?view=all&limit=50'),
        api.get<FlashcardDeck[]>('/study/decks'),
        api.get<Quiz[]>('/study/quizzes'),
        api.get<MindMap[]>('/study/mindmaps'),
        api.get<typeof graph>('/study/knowledge-graph'),
      ]);
      setNotebooks(nbRes.data);
      if (nbRes.data.length > 0 && !selectedNbId) setSelectedNbId(String(nbRes.data[0].id));
      setDecks(deckRes.data);
      if (deckRes.data.length > 0 && !activeDeck) setActiveDeck(deckRes.data[0]);
      setQuizzes(quizRes.data);
      if (quizRes.data.length > 0 && !activeQuiz) setActiveQuiz(quizRes.data[0]);
      setMindMaps(mmRes.data);
      if (mmRes.data.length > 0 && !activeMap) setActiveMap(mmRes.data[0]);
      setGraph(gRes.data);
    } catch {
      toast.error('Failed to load study studio');
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const generateFlashcards = async () => {
    if (!selectedNbId) return toast.error('Select a notebook first');
    try {
      const res = await api.post<FlashcardDeck>('/study/decks/generate', {
        notebookId: Number(selectedNbId),
        count: 8,
      });
      setDecks((prev) => [res.data, ...prev]);
      setActiveDeck(res.data);
      setCardIndex(0);
      setFlipped(false);
      toast.success('Flashcards generated!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Generation failed');
    }
  };

  const reviewCard = async (cardId: number, quality: number) => {
    const res = await api.post('/study/cards/' + cardId + '/review', { quality });
    void res;
    setFlipped(false);
    if (activeDeck) {
      setCardIndex((i) => (i + 1) % Math.max(activeDeck.cards.length, 1));
    }
    toast.success('Spaced repetition interval updated');
  };

  const generateQuiz = async () => {
    if (!selectedNbId) return toast.error('Select a notebook first');
    try {
      const res = await api.post<Quiz>('/study/quizzes/generate', {
        notebookId: Number(selectedNbId),
        count: 6,
      });
      setQuizzes((prev) => [res.data, ...prev]);
      setActiveQuiz(res.data);
      setQuizAnswers({});
      setQuizResult(null);
      toast.success('Quiz generated!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Quiz generation failed');
    }
  };

  const submitQuiz = async () => {
    if (!activeQuiz) return;
    const res = await api.post<{
      quiz: Quiz;
      score: number;
      totalQuestions: number;
      results: NonNullable<typeof quizResult>['results'];
    }>(`/study/quizzes/${activeQuiz.id}/submit`, { answers: quizAnswers });
    setQuizResult({
      score: res.data.score,
      totalQuestions: res.data.totalQuestions,
      results: res.data.results,
    });
    toast.success(`Score: ${res.data.score} / ${res.data.totalQuestions}`);
  };

  const generateMindMap = async () => {
    if (!selectedNbId) return toast.error('Select a notebook first');
    try {
      const res = await api.post<MindMap>('/study/mindmaps/generate', {
        notebookId: Number(selectedNbId),
      });
      setMindMaps((prev) => [res.data, ...prev]);
      setActiveMap(res.data);
      toast.success('Mind map generated!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Mind map failed');
    }
  };

  const addMindMapNode = async () => {
    if (!activeMap || !newNodeLabel.trim()) return;
    const id = `node-${Date.now()}`;
    const newNode = {
      id,
      label: newNodeLabel.trim(),
      x: 150 + Math.round(Math.random() * 480),
      y: 80 + Math.round(Math.random() * 320),
      color: '#0EA5E9',
      parentId: 'root',
    };
    const nextNodes = [...activeMap.nodes, newNode];
    const nextEdges = [...activeMap.edges, { id: `edge-${Date.now()}`, source: 'root', target: id }];
    const res = await api.patch<MindMap>(`/study/mindmaps/${activeMap.id}`, {
      nodes: nextNodes,
      edges: nextEdges,
    });
    setActiveMap(res.data);
    setNewNodeLabel('');
  };

  const currentCard = activeDeck?.cards[cardIndex];

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-serif text-2xl font-semibold">Study & Knowledge Studio</h1>
            <p className="text-sm text-muted-foreground">
              Generate spaced-repetition flashcards, quizzes, mind maps, and explore your knowledge graph.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedNbId}
              onChange={(e) => setSelectedNbId(e.target.value)}
              className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs font-medium"
            >
              {notebooks.map((nb) => (
                <option key={nb.id} value={nb.id}>
                  {nb.title}
                </option>
              ))}
            </select>
            <Tabs value={tab} onValueChange={(v: string) => setTab(v as typeof tab)}>
              <TabsList>
                {[
                  { id: 'flashcards', label: 'Flashcards', icon: GraduationCap },
                  { id: 'quizzes', label: 'Quizzes', icon: HelpCircle },
                  { id: 'mindmaps', label: 'Mind Maps', icon: GitBranch },
                  { id: 'graph', label: 'Knowledge Graph', icon: Network },
                ].map((t) => (
                  <TabsTrigger key={t.id} value={t.id}>
                    <t.icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t.label}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
        </div>

        {/* FLASHCARDS */}
        {tab === 'flashcards' && (
          <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
            <Card className="p-3 space-y-3">
              <Button className="w-full" size="sm" onClick={() => void generateFlashcards()}>
                <Sparkles className="h-3.5 w-3.5" /> Generate from Notebook
              </Button>
              <div className="space-y-1.5">
                {decks.map((d) => (
                  <div
                    key={d.id}
                    onClick={() => {
                      setActiveDeck(d);
                      setCardIndex(0);
                      setFlipped(false);
                    }}
                    className={cn(
                      'flex cursor-pointer items-center justify-between rounded-xl border p-2.5 text-xs',
                      activeDeck?.id === d.id ? 'border-primary bg-primary/5' : 'border-border'
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{d.title}</p>
                      <p className="text-[11px] text-muted-foreground">{d.cards.length} cards</p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void api.delete(`/study/decks/${d.id}`).then(() => {
                          setDecks((prev) => prev.filter((x) => x.id !== d.id));
                          if (activeDeck?.id === d.id) setActiveDeck(null);
                        });
                      }}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="flex min-h-[420px] flex-col items-center justify-center p-6 sm:p-10">
              {activeDeck && currentCard ? (
                <div className="w-full max-w-xl space-y-5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      Card {cardIndex + 1} of {activeDeck.cards.length}
                    </span>
                    <div className="flex items-center gap-2">
                      <Badge>{currentCard.difficulty}</Badge>
                      <button
                        onClick={() =>
                          void api
                            .patch(`/study/cards/${currentCard.id}`, {
                              isFavorite: !currentCard.isFavorite,
                            })
                            .then(() => loadAll())
                        }
                      >
                        <Star
                          className={cn(
                            'h-4 w-4',
                            currentCard.isFavorite && 'fill-amber-400 text-amber-500'
                          )}
                        />
                      </button>
                    </div>
                  </div>

                  <div
                    onClick={() => setFlipped((f) => !f)}
                    className="flex min-h-[220px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-border bg-gradient-to-br from-card to-primary/5 p-8 text-center shadow-md transition-transform active:scale-[0.99]"
                  >
                    <span className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-primary">
                      {flipped ? 'Answer' : 'Question'}
                    </span>
                    <p className="font-serif text-lg font-medium leading-relaxed">
                      {flipped ? currentCard.back : currentCard.front}
                    </p>
                    <span className="mt-4 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <RotateCw className="h-3 w-3" /> Click to flip
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button size="sm" variant="destructive" onClick={() => void reviewCard(currentCard.id, 1)}>
                      Again (1d)
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void reviewCard(currentCard.id, 3)}>
                      Hard
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void reviewCard(currentCard.id, 4)}>
                      Good
                    </Button>
                    <Button size="sm" onClick={() => void reviewCard(currentCard.id, 5)}>
                      Easy
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="text-center space-y-2">
                  <Brain className="mx-auto h-10 w-10 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">
                    Generate a flashcard deck from any notebook to begin spaced-repetition review.
                  </p>
                </div>
              )}
            </Card>
          </div>
        )}

        {/* QUIZZES */}
        {tab === 'quizzes' && (
          <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
            <Card className="p-3 space-y-3">
              <Button className="w-full" size="sm" onClick={() => void generateQuiz()}>
                <Sparkles className="h-3.5 w-3.5" /> Generate Quiz
              </Button>
              <div className="space-y-1.5">
                {quizzes.map((q) => (
                  <div
                    key={q.id}
                    onClick={() => {
                      setActiveQuiz(q);
                      setQuizAnswers(q.answers || {});
                      setQuizResult(null);
                    }}
                    className={cn(
                      'flex cursor-pointer items-center justify-between rounded-xl border p-2.5 text-xs',
                      activeQuiz?.id === q.id ? 'border-primary bg-primary/5' : 'border-border'
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{q.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {q.totalQuestions} questions {q.score !== null ? `• ${q.score}/${q.totalQuestions}` : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-6 space-y-5">
              {activeQuiz ? (
                <>
                  <div className="flex items-center justify-between border-b border-border pb-3">
                    <h2 className="font-serif text-xl font-semibold">{activeQuiz.title}</h2>
                    {quizResult && (
                      <Badge variant="success">
                        Score: {quizResult.score} / {quizResult.totalQuestions}
                      </Badge>
                    )}
                  </div>

                  <div className="space-y-4">
                    {activeQuiz.questions.map((q, idx) => {
                      const graded = quizResult?.results.find((r) => r.questionId === q.id);
                      return (
                        <div key={q.id} className="rounded-xl border border-border p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium">
                              {idx + 1}. {q.question}
                            </p>
                            <Badge variant="outline">{q.type.replace('_', ' ')}</Badge>
                          </div>

                          {q.options && q.options.length > 0 ? (
                            <div className="grid gap-1.5 sm:grid-cols-2">
                              {q.options.map((opt) => (
                                <label
                                  key={opt}
                                  className={cn(
                                    'flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-xs',
                                    quizAnswers[q.id] === opt
                                      ? 'border-primary bg-primary/10'
                                      : 'border-border'
                                  )}
                                >
                                  <input
                                    type="radio"
                                    name={q.id}
                                    checked={quizAnswers[q.id] === opt}
                                    onChange={() =>
                                      setQuizAnswers((prev) => ({ ...prev, [q.id]: opt }))
                                    }
                                  />
                                  <span>{opt}</span>
                                </label>
                              ))}
                            </div>
                          ) : (
                            <Input
                              value={quizAnswers[q.id] || ''}
                              onChange={(e) =>
                                setQuizAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                              }
                              placeholder="Type your answer..."
                            />
                          )}

                          {graded && (
                            <div
                              className={cn(
                                'rounded-lg p-2.5 text-xs',
                                graded.isCorrect
                                  ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                                  : 'bg-rose-500/10 text-rose-800 dark:text-rose-200'
                              )}
                            >
                              <div className="flex items-center gap-1.5 font-semibold">
                                {graded.isCorrect ? (
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                ) : (
                                  <XCircle className="h-3.5 w-3.5" />
                                )}
                                Correct Answer: {graded.correctAnswer}
                              </div>
                              <p className="mt-1 opacity-85">{graded.explanation}</p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <Button onClick={() => void submitQuiz()}>Submit &amp; Grade Quiz</Button>
                </>
              ) : (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  Generate a quiz from any notebook to test comprehension.
                </p>
              )}
            </Card>
          </div>
        )}

        {/* MIND MAPS */}
        {tab === 'mindmaps' && (
          <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
            <Card className="p-3 space-y-3">
              <Button className="w-full" size="sm" onClick={() => void generateMindMap()}>
                <Sparkles className="h-3.5 w-3.5" /> Generate Mind Map
              </Button>
              <div className="space-y-1.5">
                {mindMaps.map((m) => (
                  <div
                    key={m.id}
                    onClick={() => setActiveMap(m)}
                    className={cn(
                      'cursor-pointer rounded-xl border p-2.5 text-xs',
                      activeMap?.id === m.id ? 'border-primary bg-primary/5' : 'border-border'
                    )}
                  >
                    <p className="truncate font-semibold">{m.title}</p>
                    <p className="text-[11px] text-muted-foreground">{m.nodes.length} nodes</p>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-4 space-y-3">
              {activeMap ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-semibold text-sm">{activeMap.title}</h2>
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedNodeId && (
                        <>
                          <input
                            type="color"
                            title="Node Color"
                            value={
                              activeMap.nodes.find((n) => n.id === selectedNodeId)?.color ||
                              '#0EA5E9'
                            }
                            onChange={(e) => {
                              const nextNodes = activeMap.nodes.map((n) =>
                                n.id === selectedNodeId ? { ...n, color: e.target.value } : n
                              );
                              setActiveMap({ ...activeMap, nodes: nextNodes });
                              void api.patch(`/study/mindmaps/${activeMap.id}`, {
                                nodes: nextNodes,
                              });
                            }}
                            className="h-7 w-7 cursor-pointer border-0 bg-transparent"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              const nextNodes = activeMap.nodes.map((n) =>
                                n.id === selectedNodeId ? { ...n, collapsed: !n.collapsed } : n
                              );
                              setActiveMap({ ...activeMap, nodes: nextNodes });
                              void api.patch(`/study/mindmaps/${activeMap.id}`, {
                                nodes: nextNodes,
                              });
                            }}
                            title="Expand / collapse branch"
                          >
                            <Minimize2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                      <Input
                        value={newNodeLabel}
                        onChange={(e) => setNewNodeLabel(e.target.value)}
                        placeholder="Add branch node..."
                        className="h-8 w-44 text-xs"
                      />
                      <Button size="sm" onClick={() => void addMindMapNode()}>
                        <Plus className="h-3.5 w-3.5" /> Node
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const svgEl = document.getElementById('inkfolio-mindmap-svg');
                          if (!svgEl) return;
                          const xml = new XMLSerializer().serializeToString(svgEl);
                          const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `${activeMap.title.toLowerCase().replace(/\s+/g, '-')}.svg`;
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                      >
                        <Download className="h-3.5 w-3.5" /> Export
                      </Button>
                    </div>
                  </div>
                  <div className="relative h-[460px] w-full overflow-auto rounded-xl border border-border bg-muted/20">
                    <svg id="inkfolio-mindmap-svg" className="h-[520px] w-[840px]">
                      {(() => {
                        const collapsedSet = new Set(
                          activeMap.nodes.filter((n) => n.collapsed).map((n) => n.id)
                        );
                        const visibleNodes = activeMap.nodes.filter(
                          (n) => !n.parentId || !collapsedSet.has(n.parentId)
                        );
                        const visibleIds = new Set(visibleNodes.map((n) => n.id));
                        return (
                          <>
                            {activeMap.edges
                              .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
                              .map((edge) => {
                                const s = visibleNodes.find((n) => n.id === edge.source);
                                const t = visibleNodes.find((n) => n.id === edge.target);
                                if (!s || !t) return null;
                                return (
                                  <line
                                    key={edge.id}
                                    x1={s.x}
                                    y1={s.y}
                                    x2={t.x}
                                    y2={t.y}
                                    stroke="#94A3B8"
                                    strokeWidth="2"
                                  />
                                );
                              })}
                            {visibleNodes.map((node) => (
                              <g
                                key={node.id}
                                transform={`translate(${node.x}, ${node.y})`}
                                className="cursor-grab active:cursor-grabbing"
                                onPointerDown={(e) => {
                                  setSelectedNodeId(node.id);
                                  const startX = e.clientX;
                                  const startY = e.clientY;
                                  const origX = node.x;
                                  const origY = node.y;
                                  let latestNodes = activeMap.nodes;
                                  const onMove = (mv: PointerEvent) => {
                                    latestNodes = activeMap.nodes.map((n) =>
                                      n.id === node.id
                                        ? {
                                            ...n,
                                            x: Math.max(80, origX + (mv.clientX - startX)),
                                            y: Math.max(30, origY + (mv.clientY - startY)),
                                          }
                                        : n
                                    );
                                    setActiveMap((prev) =>
                                      prev ? { ...prev, nodes: latestNodes } : prev
                                    );
                                  };
                                  const onUp = () => {
                                    window.removeEventListener('pointermove', onMove);
                                    window.removeEventListener('pointerup', onUp);
                                    void api.patch(`/study/mindmaps/${activeMap.id}`, {
                                      nodes: latestNodes,
                                    });
                                  };
                                  window.addEventListener('pointermove', onMove);
                                  window.addEventListener('pointerup', onUp);
                                }}
                              >
                                <rect
                                  x={-75}
                                  y={-20}
                                  width={150}
                                  height={40}
                                  rx={12}
                                  fill={node.color || '#2563EB'}
                                  stroke={selectedNodeId === node.id ? '#0F172A' : 'none'}
                                  strokeWidth={2}
                                />
                                <text
                                  textAnchor="middle"
                                  dominantBaseline="central"
                                  fill="#FFFFFF"
                                  fontSize="11"
                                  fontWeight="600"
                                >
                                  {node.label.slice(0, 20)}
                                </text>
                              </g>
                            ))}
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                </>
              ) : (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  Generate an interactive mind map from any notebook.
                </p>
              )}
            </Card>
          </div>
        )}

        {/* KNOWLEDGE GRAPH */}
        {tab === 'graph' && (
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-lg font-semibold">Workspace Knowledge Graph</h2>
                <p className="text-xs text-muted-foreground">
                  {graph.nodes.length} nodes &bull; {graph.edges.length} connections across notebooks,
                  pages, documents, research, and shared topics.
                </p>
              </div>
            </div>
            <div className="relative h-[500px] overflow-auto rounded-xl border border-border bg-muted/20">
              <svg className="h-[560px] w-[960px]">
                {(() => {
                  const positioned = graph.nodes.map((node, idx) => {
                    const angle = (idx / Math.max(graph.nodes.length, 1)) * Math.PI * 2;
                    const radius = node.type === 'notebook' ? 140 : node.type === 'topic' ? 60 : 230;
                    return {
                      ...node,
                      x: Math.round(480 + Math.cos(angle) * radius),
                      y: Math.round(280 + Math.sin(angle) * (radius * 0.85)),
                    };
                  });
                  const colorByType: Record<string, string> = {
                    notebook: '#2563EB',
                    page: '#0EA5E9',
                    document: '#D97706',
                    research: '#10B981',
                    topic: '#8B5CF6',
                  };
                  return (
                    <>
                      {graph.edges.map((e, idx) => {
                        const s = positioned.find((n) => n.id === e.source);
                        const t = positioned.find((n) => n.id === e.target);
                        if (!s || !t) return null;
                        return (
                          <line
                            key={idx}
                            x1={s.x}
                            y1={s.y}
                            x2={t.x}
                            y2={t.y}
                            stroke="#CBD5E1"
                            strokeWidth="1.2"
                          />
                        );
                      })}
                      {positioned.map((n) => (
                        <g key={n.id} transform={`translate(${n.x}, ${n.y})`}>
                          <circle r={n.type === 'notebook' ? 18 : 12} fill={colorByType[n.type] || '#64748B'} />
                          <text
                            y={26}
                            textAnchor="middle"
                            fontSize="10"
                            fill="currentColor"
                            className="fill-foreground font-medium"
                          >
                            {n.label.slice(0, 18)}
                          </text>
                        </g>
                      ))}
                    </>
                  );
                })()}
              </svg>
            </div>
          </Card>
        )}
      </div>
    </AppShell>
  );
}

export default function StudyPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Loading study studio...</div>}>
      <StudyInner />
    </Suspense>
  );
}
