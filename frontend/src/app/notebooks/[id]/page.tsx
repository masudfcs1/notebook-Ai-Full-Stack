'use client';

import React, { useCallback, useEffect, useRef, useState, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Brush,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Cloud,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FilePlus,
  Hand,
  Highlighter,
  ImagePlus,
  Lasso,
  Layers,
  Loader2,
  Lock,
  MessageSquare,
  Minus,
  MousePointer,
  MoveRight,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pen,
  Pencil,
  Plus,
  Redo2,
  Ruler,
  Search,
  Settings2,
  Share2,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api, getStoredAccessToken } from '@/services/api';
import { useAppSelector } from '@/store/store';
import { cn, WS_URL } from '@/lib/utils';
import {
  DrawingData,
  Notebook,
  NotebookComment,
  NotebookPage,
  PageLayer,
  PageTemplate,
  StickyNoteItem,
} from '@/types/inkfolio';
import { RichTextEditor } from '@/components/editor/rich-text-editor';
import { DrawingCanvas, DrawingTool } from '@/components/editor/drawing-canvas';
import { StickyNotesLayer } from '@/components/editor/sticky-notes-layer';
import { AiAssistantPanel } from '@/components/editor/ai-assistant-panel';
import {
  ExportNotebookModal,
  ShareNotebookModal,
} from '@/components/editor/share-and-export-modals';
import { TemplatePatternSvg } from '@/components/notebook/template-preview';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/card';
import { Switch } from '@/components/ui/controls';
import { Modal } from '@/components/ui/modal';

const INK_COLORS = ['#0F172A', '#2563EB', '#DC2626', '#16A34A', '#D97706', '#9333EA', '#0D9488'];

const PAGE_DIMS: Record<string, { w: number; h: number }> = {
  A4: { w: 794, h: 1123 },
  LETTER: { w: 816, h: 1056 },
  A5: { w: 560, h: 794 },
  WIDESCREEN: { w: 1120, h: 630 },
  INFINITE: { w: 1200, h: 1600 },
};

interface HistorySnapshot {
  richTextContent: Record<string, unknown>;
  plainText: string;
  drawingData: DrawingData;
  stickyNotes: StickyNoteItem[];
}

function NotebookEditorInner() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, initialized } = useAppSelector((s) => s.auth);

  const [notebook, setNotebook] = useState<Notebook | null>(null);
  const [pages, setPages] = useState<NotebookPage[]>([]);
  const [activePageId, setActivePageId] = useState<number | null>(null);
  const [templates, setTemplates] = useState<PageTemplate[]>([]);
  const [loading, setLoading] = useState(true);

  // Layout panels
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setLeftOpen(false);
      setRightOpen(false);
    }
  }, []);
  const [rightTab, setRightTab] = useState<'ai' | 'layers' | 'page' | 'collab'>('ai');
  const [pageSearch, setPageSearch] = useState('');
  const [selectedPageIds, setSelectedPageIds] = useState<Set<number>>(new Set());

  // Editor & Stylus state
  const [editorMode, setEditorMode] = useState<'text' | 'draw'>('text');
  const [drawingTool, setDrawingTool] = useState<DrawingTool>('pen');
  const [inkColor, setInkColor] = useState('#0F172A');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [inkOpacity, setInkOpacity] = useState(1);
  const [pressureEnabled, setPressureEnabled] = useState(true);
  const [palmRejection, setPalmRejection] = useState(true);
  const [zoom, setZoom] = useState(100);
  const [showRulers, setShowRulers] = useState(false);
  const [activeLayerId, setActiveLayerId] = useState('layer-ink');

  // Autosave & History
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty' | 'error'>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const saveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const pendingPatchRef = useRef<{ pageId: number; payload: Record<string, unknown> } | null>(null);
  const undoStackRef = useRef<HistorySnapshot[]>([]);
  const redoStackRef = useRef<HistorySnapshot[]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);

  // Modals & AI Contextual
  const [shareOpen, setShareOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [contextualResult, setContextualResult] = useState<{
    action: string;
    result: string;
  } | null>(null);
  const [contextualLoading, setContextualLoading] = useState(false);

  // Collaboration & Presence
  const [presenceUsers, setPresenceUsers] = useState<
    Array<{ userId: number; name: string; avatar: string | null }>
  >([]);
  const [comments, setComments] = useState<NotebookComment[]>([]);
  const [activity, setActivity] = useState<Array<{ id: number; action: string; createdAt: string; user?: { name: string | null; email: string } | null }>>([]);
  const [newComment, setNewComment] = useState('');

  const externalInsertRef = useRef<((text: string) => void) | null>(null);
  const canvasSnapshotRef = useRef<(() => string | null) | null>(null);

  const activePage = pages.find((p) => p.id === activePageId) || pages[0] || null;
  const canEdit = notebook?.permission === 'OWNER' || notebook?.permission === 'EDITOR';
  const canComment = canEdit || notebook?.permission === 'COMMENTER';

  useEffect(() => {
    if (initialized && !user) router.replace('/login');
  }, [initialized, user, router]);

  const loadNotebook = useCallback(async () => {
    if (!params.id) return;
    setLoading(true);
    try {
      const [nbRes, tplRes] = await Promise.all([
        api.get<Notebook>(`/notebooks/${params.id}`),
        api.get<PageTemplate[]>('/templates'),
      ]);
      setNotebook(nbRes.data);
      const loadedPages = nbRes.data.pages ?? [];
      setPages(loadedPages);
      setTemplates(tplRes.data);

      const requestedPage = searchParams.get('page');
      if (requestedPage && loadedPages.some((p) => p.id === Number(requestedPage))) {
        setActivePageId(Number(requestedPage));
      } else if (loadedPages.length > 0) {
        setActivePageId(loadedPages[0].id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load notebook');
      router.replace('/notebooks');
    } finally {
      setLoading(false);
    }
  }, [params.id, searchParams, router]);

  useEffect(() => {
    if (user) void loadNotebook();
  }, [user, loadNotebook]);

  const loadCollaboration = useCallback(async () => {
    if (!notebook) return;
    try {
      const [cRes, aRes] = await Promise.all([
        api.get<NotebookComment[]>(`/collaboration/notebooks/${notebook.id}/comments`),
        api.get<typeof activity>(`/collaboration/notebooks/${notebook.id}/activity`),
      ]);
      setComments(cRes.data);
      setActivity(aRes.data);
    } catch {
      // ignore
    }
  }, [notebook]);

  useEffect(() => {
    if (notebook) void loadCollaboration();
  }, [notebook, loadCollaboration]);

  // WebSocket Realtime Sync
  useEffect(() => {
    if (!notebook) return;
    const token = getStoredAccessToken();
    if (!token) return;

    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`${WS_URL}?token=${encodeURIComponent(token)}`);
      ws.onopen = () => {
        ws?.send(
          JSON.stringify({ type: 'notebook:join', notebookId: notebook.id, pageId: activePageId })
        );
      };
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data as string) as {
            type: string;
            users?: typeof presenceUsers;
            pageId?: number;
            page?: NotebookPage;
            comment?: NotebookComment;
          };
          if (msg.type === 'presence:update' && msg.users) {
            setPresenceUsers(msg.users);
          } else if (msg.type === 'page:updated' && msg.page) {
            setPages((prev) => prev.map((p) => (p.id === msg.page!.id ? msg.page! : p)));
          } else if (msg.type === 'comment:created' && msg.comment) {
            setComments((prev) => [msg.comment!, ...prev]);
          }
        } catch {
          // ignore
        }
      };
    } catch {
      // Optional WS
    }

    return () => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'notebook:leave', notebookId: notebook.id }));
        ws.close();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notebook?.id]);

  // Warn user on browser close/refresh when changes are unsaved
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saveState === 'dirty' || saveState === 'saving') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [saveState]);

  const flushSave = useCallback(async () => {
    const pending = pendingPatchRef.current;
    if (!pending) return;
    setSaveState('saving');
    try {
      await api.patch<NotebookPage>(`/pages/${pending.pageId}`, pending.payload);
      // Only clear if no newer edits arrived during flight
      if (pendingPatchRef.current === pending) {
        pendingPatchRef.current = null;
        setSaveState('saved');
        setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      }
    } catch {
      setSaveState('error');
      toast.error('Autosave failed — click Retry in the toolbar');
    }
  }, []);

  const schedulePagePatch = useCallback(
    (pageId: number, patch: Record<string, unknown>, recordHistory = true) => {
      if (!canEdit) return;
      const current = pages.find((p) => p.id === pageId);
      if (current && recordHistory) {
        undoStackRef.current.push({
          richTextContent: current.richTextContent,
          plainText: current.plainText,
          drawingData: current.drawingData,
          stickyNotes: current.stickyNotes,
        });
        if (undoStackRef.current.length > 40) undoStackRef.current.shift();
        redoStackRef.current = [];
        setHistoryVersion((v) => v + 1);
      }

      setPages((prev) => prev.map((p) => (p.id === pageId ? { ...p, ...patch } : p)));

      const prevPending = pendingPatchRef.current;
      pendingPatchRef.current = {
        pageId,
        payload:
          prevPending && prevPending.pageId === pageId
            ? { ...prevPending.payload, ...patch }
            : patch,
      };

      setSaveState('dirty');
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        void flushSave();
      }, 1100);
    },
    [canEdit, pages, flushSave]
  );

  const handleUndo = () => {
    if (!activePage || undoStackRef.current.length === 0) return;
    const prev = undoStackRef.current.pop()!;
    redoStackRef.current.push({
      richTextContent: activePage.richTextContent,
      plainText: activePage.plainText,
      drawingData: activePage.drawingData,
      stickyNotes: activePage.stickyNotes,
    });
    setHistoryVersion((v) => v + 1);
    schedulePagePatch(activePage.id, prev as unknown as Record<string, unknown>, false);
  };

  const handleRedo = () => {
    if (!activePage || redoStackRef.current.length === 0) return;
    const next = redoStackRef.current.pop()!;
    undoStackRef.current.push({
      richTextContent: activePage.richTextContent,
      plainText: activePage.plainText,
      drawingData: activePage.drawingData,
      stickyNotes: activePage.stickyNotes,
    });
    setHistoryVersion((v) => v + 1);
    schedulePagePatch(activePage.id, next as unknown as Record<string, unknown>, false);
  };

  const addPage = async (templateSlug?: string) => {
    if (!notebook || !canEdit) return;
    try {
      const res = await api.post<NotebookPage>(`/pages/notebooks/${notebook.id}`, {
        templateId: templateSlug || notebook.defaultTemplateId,
        paperBackground: notebook.defaultPaperBg,
        pageSize: notebook.pageSize,
        insertAfterPageId: activePage?.id,
      });
      const updatedList = await api.get<NotebookPage[]>(`/pages/notebooks/${notebook.id}`);
      setPages(updatedList.data);
      setActivePageId(res.data.id);
      toast.success('Page added');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add page');
    }
  };

  const duplicatePage = async (pageId: number) => {
    if (!notebook || !canEdit) return;
    const res = await api.post<NotebookPage>(`/pages/${pageId}/duplicate`, {});
    const updatedList = await api.get<NotebookPage[]>(`/pages/notebooks/${notebook.id}`);
    setPages(updatedList.data);
    setActivePageId(res.data.id);
    toast.success('Page duplicated');
  };

  const deletePage = async (pageId: number) => {
    if (!notebook || !canEdit) return;
    try {
      await api.delete(`/pages/${pageId}`);
      const updatedList = await api.get<NotebookPage[]>(`/pages/notebooks/${notebook.id}`);
      setPages(updatedList.data);
      if (activePageId === pageId && updatedList.data.length > 0) {
        setActivePageId(updatedList.data[0].id);
      }
      toast.success('Page deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cannot delete last page');
    }
  };

  const movePage = async (index: number, delta: -1 | 1) => {
    if (!notebook || !canEdit) return;
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    const copy = [...pages];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setPages(copy);
    await api.post(`/pages/notebooks/${notebook.id}/reorder`, {
      pageIds: copy.map((p) => p.id),
    });
  };

  const addStickyNote = (content = '', kind: StickyNoteItem['kind'] = 'text') => {
    if (!activePage || !canEdit) return;
    const colors: Record<string, string> = {
      text: '#FEF08A',
      ai: '#BAE6FD',
      research: '#BBF7D0',
      task: '#FECDD3',
    };
    const nextNote: StickyNoteItem = {
      id: `sticky-${Date.now()}`,
      x: 80 + ((activePage.stickyNotes?.length ?? 0) % 4) * 35,
      y: 120 + ((activePage.stickyNotes?.length ?? 0) % 4) * 35,
      width: 220,
      height: 160,
      rotation: 0,
      color: colors[kind || 'text'] || '#FEF08A',
      content,
      zIndex: 35,
      kind,
    };
    schedulePagePatch(activePage.id, {
      stickyNotes: [...(activePage.stickyNotes ?? []), nextNote],
    });
  };

  const handleContextualAi = async (action: string, text: string) => {
    setContextualLoading(true);
    try {
      const res = await api.post<{ action: string; result: string }>('/ai/contextual', {
        action,
        text,
        notebookId: notebook?.id,
        pageId: activePage?.id,
      });
      setContextualResult(res.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'AI request failed');
    } finally {
      setContextualLoading(false);
    }
  };

  const handleCreatePageFromAi = async (title: string, content: string) => {
    if (!notebook || !canEdit) return;
    const blocks = content
      .split('\n')
      .filter(Boolean)
      .map((line) => ({ type: 'paragraph', content: [{ type: 'text', text: line }] }));
    const res = await api.post<NotebookPage>(`/pages/notebooks/${notebook.id}`, {
      title,
      richTextContent: { type: 'doc', content: blocks },
    });
    const updatedList = await api.get<NotebookPage[]>(`/pages/notebooks/${notebook.id}`);
    setPages(updatedList.data);
    setActivePageId(res.data.id);
    toast.success('Created new page from AI response');
  };

  const generateStudyArtifact = async (kind: 'flashcards' | 'quiz' | 'mindmap') => {
    if (!notebook) return;
    try {
      if (kind === 'flashcards') {
        await api.post('/study/decks/generate', { notebookId: notebook.id, count: 8 });
        toast.success('Flashcard deck generated! Opening Study Studio...');
        router.push('/study');
      } else if (kind === 'quiz') {
        await api.post('/study/quizzes/generate', { notebookId: notebook.id, count: 6 });
        toast.success('Quiz generated! Opening Study Studio...');
        router.push('/study');
      } else {
        await api.post('/study/mindmaps/generate', { notebookId: notebook.id });
        toast.success('Mind map generated! Opening Study Studio...');
        router.push('/study');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Generation failed');
    }
  };

  if (loading || !notebook || !activePage) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Opening notebook studio...</p>
        </div>
      </div>
    );
  }

  const baseDim = PAGE_DIMS[activePage.pageSize] ?? PAGE_DIMS.A4;
  const pageWidth = activePage.orientation === 'LANDSCAPE' ? baseDim.h : baseDim.w;
  const pageHeight = activePage.orientation === 'LANDSCAPE' ? baseDim.w : baseDim.h;

  const layers: PageLayer[] = Array.isArray(activePage.layers) && activePage.layers.length > 0
    ? activePage.layers
    : [
        { id: 'layer-text', name: 'Notes & Text', visible: true, locked: false, order: 0 },
        { id: 'layer-ink', name: 'Handwriting & Ink', visible: true, locked: false, order: 1 },
        { id: 'layer-sticky', name: 'Sticky Notes', visible: true, locked: false, order: 2 },
      ];

  const hiddenLayerIds = layers.filter((l) => !l.visible).map((l) => l.id);
  const lockedLayerIds = layers.filter((l) => l.locked).map((l) => l.id);
  const textLayer = layers.find((l) => l.id === 'layer-text');
  const stickyLayer = layers.find((l) => l.id === 'layer-sticky');
  const activeTemplate = templates.find((t) => t.slug === activePage.templateId);

  const filteredPages = pages.filter(
    (p) =>
      !pageSearch.trim() ||
      p.title.toLowerCase().includes(pageSearch.toLowerCase()) ||
      p.plainText.toLowerCase().includes(pageSearch.toLowerCase())
  );

  void historyVersion;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      {/* TOP TOOLBAR */}
      <header className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-3">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => router.push('/notebooks')}
            title="Back to Notebooks"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>

          <button
            onClick={() => setLeftOpen((v) => !v)}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent"
            title="Toggle Pages Sidebar"
          >
            {leftOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
          </button>

          <div className="flex min-w-0 items-center gap-1.5">
            <input
              value={notebook.title}
              readOnly={!canEdit}
              onChange={(e) => setNotebook({ ...notebook, title: e.target.value })}
              onBlur={() => {
                if (canEdit && notebook.title.trim()) {
                  void api.patch(`/notebooks/${notebook.id}`, { title: notebook.title.trim() });
                }
              }}
              className="max-w-[160px] sm:max-w-[220px] truncate rounded bg-transparent px-1.5 py-0.5 font-serif text-sm font-semibold outline-none hover:bg-muted focus:bg-muted"
            />
            <span className="text-muted-foreground">/</span>
            <input
              value={activePage.title}
              readOnly={!canEdit}
              onChange={(e) =>
                schedulePagePatch(activePage.id, { title: e.target.value }, false)
              }
              className="max-w-[140px] sm:max-w-[190px] truncate rounded bg-transparent px-1.5 py-0.5 text-xs font-medium text-muted-foreground outline-none hover:bg-muted focus:bg-muted focus:text-foreground"
            />
          </div>
        </div>

        {/* Center Undo/Redo + Autosave Status */}
        <div className="hidden items-center gap-2 md:flex">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={handleUndo}
            disabled={!canEdit || undoStackRef.current.length === 0}
            title="Undo"
          >
            <Undo2 className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={handleRedo}
            disabled={!canEdit || redoStackRef.current.length === 0}
            title="Redo"
          >
            <Redo2 className="h-4 w-4" />
          </Button>

          <div className="mx-1 h-4 w-px bg-border" />

          <div className="flex items-center gap-1.5 text-xs">
            {saveState === 'saving' && (
              <span className="flex items-center gap-1 text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving...
              </span>
            )}
            {saveState === 'dirty' && (
              <button
                onClick={() => void flushSave()}
                className="flex items-center gap-1 text-amber-600 hover:underline"
              >
                <Cloud className="h-3.5 w-3.5" /> Unsaved changes
              </button>
            )}
            {saveState === 'saved' && (
              <span className="flex items-center gap-1 text-emerald-600">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {lastSavedAt ? `Saved ${lastSavedAt}` : 'Saved'}
              </span>
            )}
            {saveState === 'error' && (
              <button
                onClick={() => void flushSave()}
                className="flex items-center gap-1 text-destructive font-medium hover:underline"
              >
                <AlertTriangle className="h-3.5 w-3.5" /> Save failed (Retry)
              </button>
            )}
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5">
          {presenceUsers.length > 1 && (
            <div className="mr-1 hidden -space-x-1.5 sm:flex" title="Live collaborators">
              {presenceUsers.slice(0, 4).map((u) => (
                <div
                  key={u.userId}
                  className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-card bg-primary text-[10px] font-bold text-primary-foreground"
                  title={u.name}
                >
                  {u.name.slice(0, 1).toUpperCase()}
                </div>
              ))}
            </div>
          )}

          <Button variant="outline" size="sm" onClick={() => setShareOpen(true)}>
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Share</span>
          </Button>

          <Button variant="outline" size="sm" onClick={() => setExportOpen(true)}>
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export</span>
          </Button>

          <Button
            variant={rightOpen && rightTab === 'ai' ? 'default' : 'outline'}
            size="sm"
            onClick={() => {
              if (rightOpen && rightTab === 'ai') setRightOpen(false);
              else {
                setRightOpen(true);
                setRightTab('ai');
              }
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">AI</span>
          </Button>

          <button
            onClick={() => setRightOpen((v) => !v)}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent"
            title="Toggle Inspector Sidebar"
          >
            {rightOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* MAIN WORKSPACE */}
      <div className="flex-1 overflow-hidden">
        <PanelGroup direction="horizontal">
          {/* LEFT SIDEBAR: PAGES */}
          {leftOpen && (
            <>
              <Panel defaultSize={18} minSize={13} maxSize={28} className="hidden md:flex flex-col border-r border-border bg-card/60">
                <div className="p-2.5 space-y-2 border-b border-border">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">Pages ({pages.length})</span>
                    {canEdit && (
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => void addPage()}>
                        <Plus className="h-3.5 w-3.5" /> Add
                      </Button>
                    )}
                  </div>
                  <div className="relative">
                    <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      value={pageSearch}
                      onChange={(e) => setPageSearch(e.target.value)}
                      placeholder="Search pages..."
                      className="h-7 pl-7 text-xs"
                    />
                  </div>
                  {selectedPageIds.size > 0 && canEdit && (
                    <div className="flex items-center justify-between rounded-lg bg-primary/10 px-2 py-1 text-[11px]">
                      <span className="font-medium text-primary">{selectedPageIds.size} selected</span>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => setExportOpen(true)}
                          className="font-medium hover:underline"
                        >
                          Export
                        </button>
                        <button
                          onClick={async () => {
                            for (const pid of Array.from(selectedPageIds)) {
                              await deletePage(pid);
                            }
                            setSelectedPageIds(new Set());
                          }}
                          className="font-medium text-destructive hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-2">
                  {filteredPages.map((p, idx) => {
                    const tpl = templates.find((t) => t.slug === p.templateId);
                    const isSelected = p.id === activePage.id;
                    return (
                      <div
                        key={p.id}
                        onClick={() => setActivePageId(p.id)}
                        className={cn(
                          'group relative cursor-pointer rounded-xl border p-2 transition-all',
                          isSelected
                            ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                            : 'border-border bg-card hover:border-primary/40'
                        )}
                      >
                        <div className="flex items-center justify-between mb-1.5 text-[11px]">
                          <label
                            className="flex items-center gap-1.5 font-medium truncate"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={selectedPageIds.has(p.id)}
                              onChange={(e) => {
                                const next = new Set(selectedPageIds);
                                if (e.target.checked) next.add(p.id);
                                else next.delete(p.id);
                                setSelectedPageIds(next);
                              }}
                              className="h-3 w-3 rounded"
                            />
                            <span className="truncate">
                              {p.pageNumber}. {p.title}
                            </span>
                          </label>
                          {canEdit && (
                            <div
                              className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                onClick={() => void movePage(idx, -1)}
                                disabled={idx === 0}
                                title="Move up"
                                className="rounded p-0.5 hover:bg-accent disabled:opacity-30"
                              >
                                <ArrowUpDown className="h-3 w-3" />
                              </button>
                              <button
                                onClick={() => void duplicatePage(p.id)}
                                title="Duplicate page"
                                className="rounded p-0.5 hover:bg-accent"
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                              <button
                                onClick={() => void deletePage(p.id)}
                                title="Delete page"
                                className="rounded p-0.5 text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>

                        <TemplatePatternSvg
                          patternType={tpl?.patternType || 'blank'}
                          paperBg={p.paperBackground}
                          compact
                          className="h-20 w-full rounded-lg border border-border/70"
                        />
                      </div>
                    );
                  })}
                </div>
              </Panel>
              <PanelResizeHandle className="hidden w-1 bg-border/60 hover:bg-primary/40 md:block" />
            </>
          )}

          {/* CENTER CANVAS */}
          <Panel defaultSize={58} minSize={35} className="flex flex-col bg-muted/40">
            {/* Drawing / Mode Ribbon */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card/90 px-3 py-1.5">
              <div className="flex items-center gap-1 rounded-lg bg-muted p-0.5">
                <button
                  onClick={() => setEditorMode('text')}
                  className={cn(
                    'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium',
                    editorMode === 'text' ? 'bg-card shadow-xs text-foreground' : 'text-muted-foreground'
                  )}
                >
                  <Type className="h-3.5 w-3.5" /> Type & Notes
                </button>
                <button
                  onClick={() => setEditorMode('draw')}
                  className={cn(
                    'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium',
                    editorMode === 'draw' ? 'bg-card shadow-xs text-foreground' : 'text-muted-foreground'
                  )}
                >
                  <Pen className="h-3.5 w-3.5" /> Stylus & Draw
                </button>
              </div>

              {editorMode === 'draw' && canEdit && (
                <div className="flex flex-wrap items-center gap-1">
                  {[
                    { id: 'select', icon: MousePointer, label: 'Select & Move' },
                    { id: 'lasso', icon: Lasso, label: 'Lasso Selection' },
                    { id: 'pen', icon: Pen, label: 'Pen' },
                    { id: 'pencil', icon: Pencil, label: 'Pencil' },
                    { id: 'highlighter', icon: Highlighter, label: 'Highlighter' },
                    { id: 'marker', icon: Brush, label: 'Marker' },
                    { id: 'eraser', icon: Eraser, label: 'Eraser' },
                    { id: 'line', icon: Minus, label: 'Line' },
                    { id: 'arrow', icon: MoveRight, label: 'Arrow' },
                    { id: 'rect', icon: Square, label: 'Rectangle' },
                    { id: 'circle', icon: Circle, label: 'Circle' },
                    { id: 'triangle', icon: Triangle, label: 'Triangle' },
                    { id: 'pan', icon: Hand, label: 'Pan' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setDrawingTool(t.id as DrawingTool)}
                      title={t.label}
                      className={cn(
                        'rounded-md p-1.5 transition-colors',
                        drawingTool === t.id
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:bg-accent'
                      )}
                    >
                      <t.icon className="h-3.5 w-3.5" />
                    </button>
                  ))}

                  <label
                    title="Insert Image onto Canvas"
                    className="cursor-pointer rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file || !activePage) return;
                        const form = new FormData();
                        form.append('image', file);
                        try {
                          const res = await api.post<{ url: string }>('/pages/upload-image', form);
                          const currentImages = activePage.drawingData?.images ?? [];
                          schedulePagePatch(activePage.id, {
                            drawingData: {
                              ...activePage.drawingData,
                              strokes: activePage.drawingData?.strokes ?? [],
                              images: [
                                ...currentImages,
                                {
                                  id: `img-${Date.now()}`,
                                  url: res.data.url,
                                  x: 120,
                                  y: 140,
                                  width: 240,
                                  height: 180,
                                  layerId: activeLayerId,
                                },
                              ],
                            },
                          });
                          toast.success('Image added to canvas');
                        } catch {
                          toast.error('Image upload failed');
                        }
                      }}
                    />
                  </label>

                  <div className="mx-1 h-4 w-px bg-border" />

                  {INK_COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setInkColor(c)}
                      className={cn(
                        'h-4 w-4 rounded-full border',
                        inkColor === c ? 'ring-2 ring-primary ring-offset-1' : 'border-border'
                      )}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input
                    type="color"
                    value={inkColor}
                    onChange={(e) => setInkColor(e.target.value)}
                    className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                    title="Custom color"
                  />

                  <input
                    type="range"
                    min={1}
                    max={14}
                    value={strokeWidth}
                    onChange={(e) => setStrokeWidth(Number(e.target.value))}
                    title={`Stroke width: ${strokeWidth}px`}
                    className="w-16 accent-primary"
                  />

                  <button
                    onClick={() => setPalmRejection((v) => !v)}
                    className={cn(
                      'rounded px-1.5 py-0.5 text-[10px] font-medium border',
                      palmRejection ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border'
                    )}
                    title="Palm rejection & pressure sensitivity"
                  >
                    Stylus {pressureEnabled ? '• Pressure' : ''}
                  </button>
                </div>
              )}

              <div className="flex items-center gap-1.5">
                {canEdit && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    onClick={() => addStickyNote('New sticky note...', 'text')}
                  >
                    <StickyNote className="h-3.5 w-3.5 text-amber-500" /> Sticky
                  </Button>
                )}

                <button
                  onClick={() => setShowRulers((v) => !v)}
                  title="Toggle Rulers & Guides"
                  className={cn(
                    'rounded-md p-1.5',
                    showRulers ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:bg-accent'
                  )}
                >
                  <Ruler className="h-3.5 w-3.5" />
                </button>

                <div className="flex items-center gap-0.5 rounded-md border border-border px-1">
                  <button
                    onClick={() => setZoom((z) => Math.max(60, z - 10))}
                    className="p-1 hover:text-primary"
                  >
                    <ZoomOut className="h-3 w-3" />
                  </button>
                  <span className="w-10 text-center text-[11px] font-mono">{zoom}%</span>
                  <button
                    onClick={() => setZoom((z) => Math.min(160, z + 10))}
                    className="p-1 hover:text-primary"
                  >
                    <ZoomIn className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>

            {/* Scrollable Paper Workspace */}
            <div className="flex-1 overflow-auto p-4 sm:p-8">
              <div className="mx-auto flex flex-col items-center">
                <div
                  style={{
                    width: pageWidth,
                    minHeight: pageHeight,
                    transform: `scale(${zoom / 100})`,
                    transformOrigin: 'top center',
                  }}
                  className="relative rounded-xl border border-border shadow-xl transition-transform"
                >
                  {/* Paper & Template Pattern Background */}
                  <TemplatePatternSvg
                    patternType={activeTemplate?.patternType || 'blank'}
                    paperBg={activePage.paperBackground}
                    className="absolute inset-0 rounded-xl"
                  />

                  {/* Optional Rulers & Guides */}
                  {showRulers && (
                    <div className="pointer-events-none absolute inset-0 z-10 border-[16px] border-sky-500/10">
                      <div className="h-full w-full border border-dashed border-sky-500/40" />
                    </div>
                  )}

                  {/* Rich Text Layer */}
                  {(!textLayer || textLayer.visible) && (
                    <div className="relative z-10 p-10 sm:p-14">
                      <RichTextEditor
                        pageId={activePage.id}
                        content={activePage.richTextContent}
                        editable={canEdit && !textLayer?.locked && editorMode === 'text'}
                        onChange={(json, plainText) =>
                          schedulePagePatch(activePage.id, { richTextContent: json, plainText })
                        }
                        onAiAction={(action, text) => void handleContextualAi(action, text)}
                        onConvertToSticky={(text) => addStickyNote(text, 'text')}
                        externalInsertRef={externalInsertRef}
                      />
                    </div>
                  )}

                  {/* Stylus & Drawing Layer */}
                  <DrawingCanvas
                    width={pageWidth}
                    height={pageHeight}
                    drawingData={activePage.drawingData || { strokes: [] }}
                    tool={drawingTool}
                    color={inkColor}
                    strokeWidth={strokeWidth}
                    opacity={inkOpacity}
                    pressureEnabled={pressureEnabled}
                    palmRejection={palmRejection}
                    activeLayerId={activeLayerId}
                    hiddenLayerIds={hiddenLayerIds}
                    lockedLayerIds={lockedLayerIds}
                    interactive={canEdit && editorMode === 'draw'}
                    onChange={(nextDrawing) =>
                      schedulePagePatch(activePage.id, { drawingData: nextDrawing })
                    }
                    onExportSnapshotRef={canvasSnapshotRef}
                  />

                  {/* Sticky Notes Layer */}
                  <StickyNotesLayer
                    notes={activePage.stickyNotes || []}
                    visible={!stickyLayer || stickyLayer.visible}
                    locked={Boolean(stickyLayer?.locked)}
                    editable={canEdit}
                    onChange={(nextStickies) =>
                      schedulePagePatch(activePage.id, { stickyNotes: nextStickies })
                    }
                  />
                </div>
              </div>
            </div>

            {/* Bottom Page Navigation Bar */}
            <div className="flex h-10 shrink-0 items-center justify-between border-t border-border bg-card px-4 text-xs">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2"
                  disabled={activePage.pageNumber <= 1}
                  onClick={() => {
                    const idx = pages.findIndex((p) => p.id === activePage.id);
                    if (idx > 0) setActivePageId(pages[idx - 1].id);
                  }}
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </Button>
                <span className="font-medium">
                  Page {activePage.pageNumber} of {pages.length}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2"
                  disabled={activePage.pageNumber >= pages.length}
                  onClick={() => {
                    const idx = pages.findIndex((p) => p.id === activePage.id);
                    if (idx < pages.length - 1) setActivePageId(pages[idx + 1].id);
                  }}
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => void generateStudyArtifact('flashcards')}
                  className="rounded-md border border-border px-2 py-1 text-[11px] hover:bg-accent"
                >
                  → Flashcards
                </button>
                <button
                  onClick={() => void generateStudyArtifact('quiz')}
                  className="rounded-md border border-border px-2 py-1 text-[11px] hover:bg-accent"
                >
                  → Quiz
                </button>
                <button
                  onClick={() => void generateStudyArtifact('mindmap')}
                  className="hidden sm:inline-block rounded-md border border-border px-2 py-1 text-[11px] hover:bg-accent"
                >
                  → Mind Map
                </button>
              </div>
            </div>
          </Panel>

          {/* RIGHT SIDEBAR: AI, LAYERS, PAGE SETTINGS, COLLAB */}
          {rightOpen && (
            <>
              <PanelResizeHandle className="hidden w-1 bg-border/60 hover:bg-primary/40 md:block" />
              <Panel defaultSize={24} minSize={18} maxSize={38} className="hidden md:flex flex-col border-l border-border bg-card">
                <div className="grid grid-cols-4 border-b border-border p-1 text-[11px] font-medium">
                  {[
                    { id: 'ai', label: 'AI', icon: Sparkles },
                    { id: 'layers', label: 'Layers', icon: Layers },
                    { id: 'page', label: 'Page', icon: Settings2 },
                    { id: 'collab', label: 'Collab', icon: MessageSquare },
                  ].map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setRightTab(t.id as typeof rightTab)}
                      className={cn(
                        'flex items-center justify-center gap-1 rounded-lg py-1.5 transition-colors',
                        rightTab === t.id
                          ? 'bg-primary/10 text-primary'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <t.icon className="h-3.5 w-3.5" />
                      <span>{t.label}</span>
                    </button>
                  ))}
                </div>

                {rightTab === 'ai' && (
                  <AiAssistantPanel
                    notebookId={notebook.id}
                    currentPageId={activePage.id}
                    onInsertIntoPage={(txt) => {
                      if (externalInsertRef.current) externalInsertRef.current(txt);
                      else toast.info('Switch to Type & Notes mode to insert directly');
                    }}
                    onSaveAsSticky={(txt, kind) => addStickyNote(txt, kind || 'ai')}
                    onCreatePageFromAi={handleCreatePageFromAi}
                    onGetCanvasSnapshot={() => canvasSnapshotRef.current?.() ?? null}
                  />
                )}

                {rightTab === 'layers' && (
                  <div className="flex-1 overflow-y-auto p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">Page Layers</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs"
                        onClick={() => {
                          const newLayer: PageLayer = {
                            id: `layer-${Date.now()}`,
                            name: `Layer ${layers.length + 1}`,
                            visible: true,
                            locked: false,
                            order: layers.length,
                          };
                          schedulePagePatch(activePage.id, { layers: [...layers, newLayer] });
                          setActiveLayerId(newLayer.id);
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" /> Add
                      </Button>
                    </div>

                    <div className="space-y-2">
                      {layers.map((layer, lIdx) => (
                        <div
                          key={layer.id}
                          onClick={() => setActiveLayerId(layer.id)}
                          className={cn(
                            'flex items-center justify-between rounded-xl border p-2.5 text-xs cursor-pointer',
                            activeLayerId === layer.id
                              ? 'border-primary bg-primary/5'
                              : 'border-border'
                          )}
                        >
                          <input
                            value={layer.name}
                            onChange={(e) =>
                              schedulePagePatch(activePage.id, {
                                layers: layers.map((l) =>
                                  l.id === layer.id ? { ...l, name: e.target.value } : l
                                ),
                              })
                            }
                            onClick={(e) => e.stopPropagation()}
                            className="bg-transparent font-medium outline-none flex-1 min-w-0"
                          />
                          <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              disabled={lIdx === 0}
                              onClick={() => {
                                const copy = [...layers];
                                [copy[lIdx - 1], copy[lIdx]] = [copy[lIdx], copy[lIdx - 1]];
                                schedulePagePatch(activePage.id, {
                                  layers: copy.map((l, idx) => ({ ...l, order: idx })),
                                });
                              }}
                              className="rounded p-1 hover:bg-accent disabled:opacity-30"
                              title="Move layer up"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              disabled={lIdx === layers.length - 1}
                              onClick={() => {
                                const copy = [...layers];
                                [copy[lIdx + 1], copy[lIdx]] = [copy[lIdx], copy[lIdx + 1]];
                                schedulePagePatch(activePage.id, {
                                  layers: copy.map((l, idx) => ({ ...l, order: idx })),
                                });
                              }}
                              className="rounded p-1 hover:bg-accent disabled:opacity-30"
                              title="Move layer down"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                            <button
                              onClick={() =>
                                schedulePagePatch(activePage.id, {
                                  layers: layers.map((l) =>
                                    l.id === layer.id ? { ...l, visible: !l.visible } : l
                                  ),
                                })
                              }
                              className="rounded p-1 hover:bg-accent"
                              title={layer.visible ? 'Hide' : 'Show'}
                            >
                              {layer.visible ? (
                                <Eye className="h-3.5 w-3.5" />
                              ) : (
                                <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
                              )}
                            </button>
                            <button
                              onClick={() =>
                                schedulePagePatch(activePage.id, {
                                  layers: layers.map((l) =>
                                    l.id === layer.id ? { ...l, locked: !l.locked } : l
                                  ),
                                })
                              }
                              className="rounded p-1 hover:bg-accent"
                              title={layer.locked ? 'Unlock' : 'Lock'}
                            >
                              {layer.locked ? (
                                <Lock className="h-3.5 w-3.5 text-amber-600" />
                              ) : (
                                <Unlock className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="border-t border-border pt-3 space-y-2 text-xs">
                      <p className="font-semibold text-muted-foreground">Objects on Page</p>
                      <p className="text-muted-foreground">
                        Ink strokes: {activePage.drawingData?.strokes?.length ?? 0} • Sticky notes:{' '}
                        {activePage.stickyNotes?.length ?? 0}
                      </p>
                      {canEdit && (activePage.drawingData?.strokes?.length ?? 0) > 0 && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full text-destructive"
                          onClick={() =>
                            schedulePagePatch(activePage.id, {
                              drawingData: { strokes: [], shapes: [], images: [] },
                            })
                          }
                        >
                          Clear All Ink Strokes
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                {rightTab === 'page' && (
                  <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
                    <div>
                      <label className="mb-1 block font-semibold">Page Template</label>
                      <select
                        value={activePage.templateId}
                        disabled={!canEdit}
                        onChange={(e) => {
                          const tpl = templates.find((t) => t.slug === e.target.value);
                          schedulePagePatch(activePage.id, {
                            templateId: e.target.value,
                            ...(tpl ? { paperBackground: tpl.paperBg } : {}),
                          });
                        }}
                        className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs"
                      >
                        {templates.map((t) => (
                          <option key={t.slug} value={t.slug}>
                            {t.name} ({t.category})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block font-semibold">Paper Background</label>
                      <div className="flex items-center gap-2">
                        {['#FAF8F4', '#FFFFFF', '#FDF9F2', '#F4F7F5', '#F8FAFC'].map((hex) => (
                          <button
                            key={hex}
                            disabled={!canEdit}
                            onClick={() =>
                              schedulePagePatch(activePage.id, { paperBackground: hex })
                            }
                            className={cn(
                              'h-7 w-7 rounded-full border',
                              activePage.paperBackground === hex && 'ring-2 ring-primary'
                            )}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                        <input
                          type="color"
                          disabled={!canEdit}
                          value={activePage.paperBackground}
                          onChange={(e) =>
                            schedulePagePatch(activePage.id, { paperBackground: e.target.value })
                          }
                          className="h-7 w-7 cursor-pointer border-0 bg-transparent"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block font-semibold">Page Size</label>
                        <select
                          value={activePage.pageSize}
                          disabled={!canEdit}
                          onChange={(e) =>
                            schedulePagePatch(activePage.id, { pageSize: e.target.value })
                          }
                          className="h-8 w-full rounded-lg border border-input bg-card px-2 text-xs"
                        >
                          <option value="A4">A4</option>
                          <option value="LETTER">Letter</option>
                          <option value="A5">A5</option>
                          <option value="WIDESCREEN">Widescreen</option>
                          <option value="INFINITE">Infinite</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold">Orientation</label>
                        <select
                          value={activePage.orientation}
                          disabled={!canEdit}
                          onChange={(e) =>
                            schedulePagePatch(activePage.id, { orientation: e.target.value })
                          }
                          className="h-8 w-full rounded-lg border border-input bg-card px-2 text-xs"
                        >
                          <option value="PORTRAIT">Portrait</option>
                          <option value="LANDSCAPE">Landscape</option>
                        </select>
                      </div>
                    </div>

                    <div className="rounded-xl border border-border p-3 space-y-2.5">
                      <p className="font-semibold">Stylus & Ink Settings</p>
                      <label className="flex items-center justify-between">
                        <span>Pressure Sensitivity</span>
                        <Switch
                          checked={pressureEnabled}
                          onCheckedChange={setPressureEnabled}
                        />
                      </label>
                      <label className="flex items-center justify-between">
                        <span>Palm Rejection</span>
                        <Switch
                          checked={palmRejection}
                          onCheckedChange={setPalmRejection}
                        />
                      </label>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span>Ink Opacity</span>
                          <span>{Math.round(inkOpacity * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0.2}
                          max={1}
                          step={0.05}
                          value={inkOpacity}
                          onChange={(e) => setInkOpacity(Number(e.target.value))}
                          className="w-full accent-primary"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {rightTab === 'collab' && (
                  <div className="flex flex-1 flex-col overflow-hidden p-3 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">Comments ({comments.length})</span>
                      <Badge variant="outline">{notebook.permission || 'OWNER'}</Badge>
                    </div>

                    {canComment && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!newComment.trim()) return;
                          const mentions = Array.from(
                            newComment.matchAll(/@([^\s@]+)/g),
                            (m) => m[1]
                          );
                          await api.post(`/collaboration/notebooks/${notebook.id}/comments`, {
                            pageId: activePage.id,
                            content: newComment.trim(),
                            mentions,
                          });
                          setNewComment('');
                          void loadCollaboration();
                        }}
                        className="flex gap-1.5"
                      >
                        <Input
                          value={newComment}
                          onChange={(e) => setNewComment(e.target.value)}
                          placeholder="Add comment or @mention..."
                          className="h-8 text-xs"
                        />
                        <Button type="submit" size="sm" className="h-8">
                          Post
                        </Button>
                      </form>
                    )}

                    <div className="flex-1 overflow-y-auto space-y-2">
                      {comments.map((c) => (
                        <div
                          key={c.id}
                          className={cn(
                            'rounded-xl border p-2.5 space-y-1.5',
                            c.resolved ? 'border-border/50 opacity-60' : 'border-border bg-card'
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold">{c.author.name || c.author.email}</span>
                            <button
                              onClick={() =>
                                void api
                                  .patch(`/collaboration/comments/${c.id}`, {
                                    resolved: !c.resolved,
                                  })
                                  .then(() => loadCollaboration())
                              }
                              className="inline-flex items-center gap-1 text-[10px] text-primary hover:underline"
                            >
                              <Check className="h-3 w-3" />
                              {c.resolved ? 'Reopen' : 'Resolve'}
                            </button>
                          </div>
                          <p className="text-muted-foreground">{c.content}</p>
                        </div>
                      ))}

                      {activity.length > 0 && (
                        <div className="pt-3 border-t border-border space-y-1.5">
                          <p className="font-semibold text-muted-foreground">Activity History</p>
                          {activity.slice(0, 8).map((act) => (
                            <div key={act.id} className="text-[11px] text-muted-foreground">
                              <span className="font-medium text-foreground">
                                {act.user?.name || act.user?.email || 'User'}
                              </span>{' '}
                              • {act.action}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </Panel>
            </>
          )}
        </PanelGroup>

        {/* Mobile Left Pages Drawer */}
        {leftOpen && (
          <div className="fixed inset-0 z-40 flex md:hidden">
            <div className="fixed inset-0 bg-black/40" onClick={() => setLeftOpen(false)} />
            <div className="relative z-50 flex w-72 flex-col border-r border-border bg-card p-3 space-y-3 overflow-y-auto">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Pages ({pages.length})</span>
                {canEdit && (
                  <Button size="sm" variant="ghost" onClick={() => void addPage()}>
                    <Plus className="h-3.5 w-3.5" /> Add
                  </Button>
                )}
              </div>
              {filteredPages.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setActivePageId(p.id);
                    setLeftOpen(false);
                  }}
                  className={cn(
                    'w-full rounded-xl border p-2.5 text-left text-xs',
                    p.id === activePage.id ? 'border-primary bg-primary/10' : 'border-border'
                  )}
                >
                  {p.pageNumber}. {p.title}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Mobile Right AI Drawer */}
        {rightOpen && (
          <div className="fixed inset-0 z-40 flex justify-end md:hidden">
            <div className="fixed inset-0 bg-black/40" onClick={() => setRightOpen(false)} />
            <div className="relative z-50 flex w-80 max-w-[92vw] flex-col border-l border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-3 py-2">
                <span className="text-xs font-semibold">AI &amp; Voice Assistant</span>
                <button onClick={() => setRightOpen(false)} className="text-xs text-muted-foreground">
                  Close
                </button>
              </div>
              <AiAssistantPanel
                notebookId={notebook.id}
                currentPageId={activePage.id}
                onInsertIntoPage={(txt) => {
                  externalInsertRef.current?.(txt);
                  setRightOpen(false);
                }}
                onSaveAsSticky={(txt, kind) => {
                  addStickyNote(txt, kind || 'ai');
                  setRightOpen(false);
                }}
                onCreatePageFromAi={handleCreatePageFromAi}
                onGetCanvasSnapshot={() => canvasSnapshotRef.current?.() ?? null}
              />
            </div>
          </div>
        )}
      </div>

      {/* Contextual AI Result Modal */}
      <Modal
        open={Boolean(contextualResult) || contextualLoading}
        onClose={() => {
          setContextualResult(null);
          setContextualLoading(false);
        }}
        title={contextualLoading ? 'Notebook AI is thinking...' : `AI: ${contextualResult?.action}`}
        maxWidth="lg"
      >
        {contextualLoading ? (
          <div className="flex items-center justify-center py-8 gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-primary" /> Analyzing selected text...
          </div>
        ) : (
          contextualResult && (
            <div className="space-y-4">
              <div className="max-h-72 overflow-y-auto rounded-xl border border-border bg-muted/40 p-4 text-sm whitespace-pre-wrap">
                {contextualResult.result}
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    addStickyNote(contextualResult.result, 'ai');
                    setContextualResult(null);
                    toast.success('Added as sticky note');
                  }}
                >
                  <StickyNote className="h-4 w-4 text-amber-500" /> Save as Sticky Note
                </Button>
                <Button
                  onClick={() => {
                    externalInsertRef.current?.(contextualResult.result);
                    setContextualResult(null);
                    toast.success('Inserted into page');
                  }}
                >
                  <FilePlus className="h-4 w-4" /> Insert into Page
                </Button>
              </div>
            </div>
          )
        )}
      </Modal>

      <ShareNotebookModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        notebookId={notebook.id}
        isOwner={notebook.permission === 'OWNER'}
      />

      <ExportNotebookModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        notebookId={notebook.id}
        pages={pages}
        currentPageId={activePage.id}
      />
    </div>
  );
}

export default function NotebookEditorPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Loading editor...</div>}>
      <NotebookEditorInner />
    </Suspense>
  );
}
