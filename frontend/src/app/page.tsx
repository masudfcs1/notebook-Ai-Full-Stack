'use client';

import React, { useCallback, useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  FileText,
  FileUp,
  Globe,
  GraduationCap,
  Plus,
  Search,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { api } from '@/services/api';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { loginDemoUser } from '@/store/authSlice';
import { setCommandPaletteOpen } from '@/store/uiSlice';
import { AppShell } from '@/components/layout/app-shell';
import { NotebookCard } from '@/components/notebook/notebook-card';
import { CreateNotebookModal } from '@/components/notebook/create-notebook-modal';
import { Button } from '@/components/ui/button';
import { Card, Badge, Skeleton } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { formatRelativeDate } from '@/lib/utils';
import {
  AiConversation,
  Automation,
  InkfolioDocument,
  Notebook,
  ResearchSession,
  TaskItem,
} from '@/types/inkfolio';

interface DashboardData {
  stats: {
    totalNotebooks: number;
    totalPages: number;
    sharedCount: number;
    activeAutomations: number;
    pendingTasks: number;
  };
  recentNotebooks: Notebook[];
  favoriteNotebooks: Notebook[];
  sharedNotebooks: Notebook[];
  recentDocuments: InkfolioDocument[];
  recentAiConversations: AiConversation[];
  recentResearch: ResearchSession[];
  upcomingAutomations: Automation[];
  upcomingTasks: TaskItem[];
}

function DashboardInner() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { user } = useAppSelector((s) => s.auth);

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<Notebook | null>(null);
  const [renameTitle, setRenameTitle] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      const res = await api.get<DashboardData>('/notebooks/dashboard');
      setData(res.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadDashboard();
    } else {
      setLoading(false);
    }
  }, [user, loadDashboard]);

  const handleAuthGate = (action: () => void) => {
    if (!user) {
      router.push('/login');
      return;
    }
    action();
  };

  const handleDemoLaunch = async () => {
    const res = await dispatch(loginDemoUser());
    if (loginDemoUser.fulfilled.match(res)) {
      toast.success('Demo workspace loaded!');
      void loadDashboard();
    } else {
      toast.error((res.payload as string) || 'Could not launch demo workspace');
    }
  };

  const handleToggleFavorite = async (nb: Notebook) => {
    await api.patch(`/notebooks/${nb.id}`, { isFavorite: !nb.isFavorite });
    void loadDashboard();
  };

  const handleDuplicate = async (nb: Notebook) => {
    await api.post(`/notebooks/${nb.id}/duplicate`, {});
    toast.success('Notebook duplicated');
    void loadDashboard();
  };

  const handleArchive = async (nb: Notebook) => {
    await api.patch(`/notebooks/${nb.id}`, { isArchived: !nb.isArchived });
    toast.success(nb.isArchived ? 'Notebook unarchived' : 'Notebook archived');
    void loadDashboard();
  };

  const handleTrash = async (nb: Notebook) => {
    await api.post(`/notebooks/${nb.id}/trash`, {});
    toast.success('Notebook moved to trash');
    void loadDashboard();
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameTitle.trim()) return;
    await api.patch(`/notebooks/${renameTarget.id}`, { title: renameTitle.trim() });
    toast.success('Notebook renamed');
    setRenameTarget(null);
    void loadDashboard();
  };

  return (
    <AppShell
      allowGuest
      onCreateNotebook={() => handleAuthGate(() => setCreateOpen(true))}
    >
      <div className="mx-auto max-w-7xl space-y-8">
        {/* Welcome Hero */}
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-gradient-to-br from-card via-card to-primary/5 p-6 shadow-xs md:flex-row md:items-center">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Notebook AI Intelligent Workspace
            </p>
            <h1 className="font-serif text-2xl font-semibold sm:text-3xl">
              {user
                ? `Welcome back, ${user.name?.split(' ')[0] || 'Creator'}`
                : 'Welcome to Notebook AI'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {user && data
                ? `${data.stats.totalNotebooks} notebooks • ${data.stats.totalPages} pages • ${data.stats.activeAutomations} active AI schedules`
                : 'Digital handwriting, structured notes, annotated PDFs, cited AI research, and scheduled workflows.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {user ? (
              <>
                <Button variant="outline" onClick={() => dispatch(setCommandPaletteOpen(true))}>
                  <Search className="h-4 w-4" />
                  Search Everything
                </Button>
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Create New Notebook
                </Button>
              </>
            ) : (
              <>
                <Button onClick={() => void handleDemoLaunch()}>
                  <Sparkles className="h-4 w-4" />
                  Launch Demo Workspace
                </Button>
                <Link href="/templates">
                  <Button variant="outline">
                    <BookOpen className="h-4 w-4" />
                    Browse 50+ Templates
                  </Button>
                </Link>
                <Link href="/login">
                  <Button variant="ghost">Sign in</Button>
                </Link>
              </>
            )}
          </div>
        </section>

        {/* Quick Actions */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            {
              title: 'New Notebook',
              subtitle: '50+ templates',
              icon: BookOpen,
              color: 'text-primary bg-primary/10',
              onClick: () => setCreateOpen(true),
            },
            {
              title: 'Upload PDF',
              subtitle: 'Annotate & summarize',
              icon: FileUp,
              color: 'text-amber-600 bg-amber-500/10',
              onClick: () => router.push('/documents'),
            },
            {
              title: 'Live Research',
              subtitle: 'Cited web briefs',
              icon: Globe,
              color: 'text-emerald-600 bg-emerald-500/10',
              onClick: () => router.push('/research'),
            },
            {
              title: 'AI Automation',
              subtitle: 'Scheduled tasks',
              icon: CalendarClock,
              color: 'text-violet-600 bg-violet-500/10',
              onClick: () => router.push('/automations'),
            },
            {
              title: 'Study Studio',
              subtitle: 'Cards, quiz & graph',
              icon: GraduationCap,
              color: 'text-rose-600 bg-rose-500/10',
              onClick: () => router.push('/study'),
            },
          ].map((action) => (
            <button
              key={action.title}
              onClick={action.onClick}
              className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5 text-left transition-all hover:border-primary/40 hover:shadow-sm"
            >
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${action.color}`}>
                <action.icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{action.title}</div>
                <div className="truncate text-xs text-muted-foreground">{action.subtitle}</div>
              </div>
            </button>
          ))}
        </section>

        {/* Recent Notebooks */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-semibold">Recent Notebooks</h2>
            <Link href="/notebooks" className="text-xs font-medium text-primary hover:underline">
              View all notebooks →
            </Link>
          </div>

          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-56 w-full rounded-2xl" />
              ))}
            </div>
          ) : data && data.recentNotebooks.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.recentNotebooks.map((nb) => (
                <NotebookCard
                  key={nb.id}
                  notebook={nb}
                  onToggleFavorite={(item) => void handleToggleFavorite(item)}
                  onRename={(item) => {
                    setRenameTarget(item);
                    setRenameTitle(item.title);
                  }}
                  onDuplicate={(item) => void handleDuplicate(item)}
                  onArchive={(item) => void handleArchive(item)}
                  onTrashOrDelete={(item) => void handleTrash(item)}
                />
              ))}
            </div>
          ) : !user ? (
            <Card className="p-6 sm:p-8 space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <Badge className="mb-2">Guest Preview Mode</Badge>
                  <h3 className="font-serif text-xl font-semibold">
                    Explore Notebook AI instantly with a pre-filled Demo Workspace
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Launch the live demo user with one click to edit notebooks, draw with the
                    stylus, add sticky notes, test AI &amp; research, or sign in with your own
                    account.
                  </p>
                </div>
                <div className="flex flex-wrap shrink-0 gap-2">
                  <Button onClick={() => void handleDemoLaunch()}>
                    <Sparkles className="h-4 w-4" /> Enter Demo User
                  </Button>
                  <Link href="/login">
                    <Button variant="outline">Sign in</Button>
                  </Link>
                  <Link href="/register">
                    <Button variant="secondary">Create Account</Button>
                  </Link>
                </div>
              </div>

              <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-3">
                {[
                  {
                    title: 'Machine Learning & Transformers',
                    color: '#2B4C7E',
                    badge: 'Cornell Notes • Ink + Sticky',
                    desc: 'Scaled dot-product attention notes, diagram strokes, and AI study cues.',
                  },
                  {
                    title: 'Product Roadmap & Design Sprint',
                    color: '#0F766E',
                    badge: 'Dot Grid • Planning',
                    desc: 'Sprint milestones, UI wireframes, and collaborative team comments.',
                  },
                  {
                    title: '50+ Templates & PDF Studio',
                    color: '#7C2D12',
                    badge: 'Open Guest Gallery',
                    desc: 'Preview engineering graphs, music staves, planners, and custom layouts.',
                  },
                ].map((sample) => (
                  <div
                    key={sample.title}
                    onClick={() =>
                      sample.title.includes('50+ Templates')
                        ? router.push('/templates')
                        : void handleDemoLaunch()
                    }
                    className="group cursor-pointer overflow-hidden rounded-2xl border border-border bg-card shadow-xs transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                  >
                    <div
                      className="flex h-28 flex-col justify-between p-4 text-white"
                      style={{ backgroundColor: sample.color }}
                    >
                      <span className="self-start rounded bg-black/25 px-2 py-0.5 text-[10px]">
                        {sample.badge}
                      </span>
                      <h4 className="font-serif text-base font-semibold leading-snug">
                        {sample.title}
                      </h4>
                    </div>
                    <div className="p-3.5 text-xs text-muted-foreground">{sample.desc}</div>
                  </div>
                ))}
              </div>
            </Card>
          ) : (
            <Card className="flex flex-col items-center justify-center p-10 text-center">
              <BookOpen className="h-10 w-10 text-muted-foreground/50" />
              <h3 className="mt-3 font-medium">No notebooks yet</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Create your first digital notebook to start writing, sketching, and researching.
              </p>
              <Button className="mt-4" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" /> Create Notebook
              </Button>
            </Card>
          )}
        </section>

        {/* Favorite & Shared Notebooks */}
        {data && (data.favoriteNotebooks.length > 0 || data.sharedNotebooks.length > 0) && (
          <div className="grid gap-6 lg:grid-cols-2">
            {data.favoriteNotebooks.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                  <h2 className="font-serif text-lg font-semibold">Favorites</h2>
                </div>
                <div className="space-y-2.5">
                  {data.favoriteNotebooks.slice(0, 4).map((nb) => (
                    <NotebookCard
                      key={nb.id}
                      notebook={nb}
                      viewMode="list"
                      onToggleFavorite={(item) => void handleToggleFavorite(item)}
                      onRename={(item) => {
                        setRenameTarget(item);
                        setRenameTitle(item.title);
                      }}
                      onDuplicate={(item) => void handleDuplicate(item)}
                      onArchive={(item) => void handleArchive(item)}
                      onTrashOrDelete={(item) => void handleTrash(item)}
                    />
                  ))}
                </div>
              </section>
            )}

            {data.sharedNotebooks.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-primary" />
                  <h2 className="font-serif text-lg font-semibold">Shared with Me</h2>
                </div>
                <div className="space-y-2.5">
                  {data.sharedNotebooks.slice(0, 4).map((nb) => (
                    <NotebookCard
                      key={nb.id}
                      notebook={nb}
                      viewMode="list"
                      onToggleFavorite={(item) => void handleToggleFavorite(item)}
                      onRename={(item) => {
                        setRenameTarget(item);
                        setRenameTitle(item.title);
                      }}
                      onDuplicate={(item) => void handleDuplicate(item)}
                      onArchive={(item) => void handleArchive(item)}
                      onTrashOrDelete={(item) => void handleTrash(item)}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* Bottom Intelligence Row: Documents, AI Activity, Upcoming Tasks/Automations */}
        <section className="grid gap-6 lg:grid-cols-3">
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-amber-600" />
                <h3 className="font-semibold text-sm">Recent Documents</h3>
              </div>
              <Link href="/documents" className="text-xs text-primary hover:underline">
                Library
              </Link>
            </div>
            {data?.recentDocuments.length ? (
              <div className="space-y-2">
                {data.recentDocuments.map((doc) => (
                  <Link
                    key={doc.id}
                    href={`/documents?id=${doc.id}`}
                    className="flex items-center justify-between rounded-lg border border-border/60 p-2.5 text-xs hover:bg-accent"
                  >
                    <span className="truncate font-medium">{doc.title}</span>
                    <Badge variant="secondary">{doc.pageCount}p</Badge>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="py-4 text-xs text-muted-foreground">No documents uploaded yet.</p>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <h3 className="font-semibold text-sm">Recent AI & Research</h3>
              </div>
              <Link href="/research" className="text-xs text-primary hover:underline">
                Research
              </Link>
            </div>
            {data && (data.recentResearch.length > 0 || data.recentAiConversations.length > 0) ? (
              <div className="space-y-2">
                {data.recentResearch.slice(0, 3).map((r) => (
                  <Link
                    key={`res-${r.id}`}
                    href={`/research?id=${r.id}`}
                    className="flex items-center justify-between rounded-lg border border-border/60 p-2.5 text-xs hover:bg-accent"
                  >
                    <span className="truncate font-medium">{r.query}</span>
                    <Badge variant="success">Web</Badge>
                  </Link>
                ))}
                {data.recentAiConversations.slice(0, 2).map((c) => (
                  <div
                    key={`ai-${c.id}`}
                    className="flex items-center justify-between rounded-lg border border-border/60 p-2.5 text-xs"
                  >
                    <span className="truncate font-medium">{c.title}</span>
                    <span className="text-muted-foreground">{formatRelativeDate(c.updatedAt)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-4 text-xs text-muted-foreground">
                Start a web research session or ask AI inside any notebook.
              </p>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <h3 className="font-semibold text-sm">Upcoming Tasks & Schedules</h3>
              </div>
              <Link href="/automations" className="text-xs text-primary hover:underline">
                Manage
              </Link>
            </div>
            {data && (data.upcomingAutomations.length > 0 || data.upcomingTasks.length > 0) ? (
              <div className="space-y-2">
                {data.upcomingAutomations.slice(0, 3).map((a) => (
                  <Link
                    key={`auto-${a.id}`}
                    href="/automations"
                    className="flex items-center justify-between rounded-lg border border-border/60 p-2.5 text-xs hover:bg-accent"
                  >
                    <span className="truncate font-medium">{a.name}</span>
                    <Badge>{a.frequency}</Badge>
                  </Link>
                ))}
                {data.upcomingTasks.slice(0, 3).map((t) => (
                  <div
                    key={`task-${t.id}`}
                    className="flex items-center justify-between rounded-lg border border-border/60 p-2.5 text-xs"
                  >
                    <span className="truncate">{t.title}</span>
                    <Badge variant="outline">{t.priority}</Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-4 text-xs text-muted-foreground">No upcoming tasks or schedules.</p>
            )}
          </Card>
        </section>
      </div>

      <CreateNotebookModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(nb) => router.push(`/notebooks/${nb.id}`)}
      />

      <Modal
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Rename Notebook"
        maxWidth="sm"
      >
        <form onSubmit={(e) => void handleRenameSubmit(e)} className="space-y-4">
          <Input value={renameTitle} onChange={(e) => setRenameTitle(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button type="submit">Save</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Loading dashboard...</div>}>
      <DashboardInner />
    </Suspense>
  );
}
