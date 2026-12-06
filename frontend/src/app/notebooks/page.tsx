'use client';

import React, { useCallback, useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { toast } from 'sonner';
import {
  Folder as FolderIcon,
  FolderPlus,
  Grid,
  List,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '@/services/api';
import { Folder, Notebook } from '@/types/inkfolio';
import { AppShell } from '@/components/layout/app-shell';
import { NotebookCard } from '@/components/notebook/notebook-card';
import { CreateNotebookModal } from '@/components/notebook/create-notebook-modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, Skeleton } from '@/components/ui/card';
import { ConfirmDialog, Modal } from '@/components/ui/modal';
import { cn } from '@/lib/utils';

function SortableNotebookItem({
  notebook,
  viewMode,
  children,
}: {
  notebook: Notebook;
  viewMode: 'grid' | 'list';
  children: React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: notebook.id,
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={cn(viewMode === 'list' && 'w-full')}
    >
      {children}
    </div>
  );
}

function NotebooksInner() {
  const router = useRouter();
  const params = useSearchParams();
  const view = (params.get('view') || 'all') as
    | 'all'
    | 'recent'
    | 'favorites'
    | 'shared'
    | 'archived'
    | 'trashed';

  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'lastEditedAt' | 'createdAt' | 'title' | 'sortOrder'>(
    'lastEditedAt'
  );
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(params.get('create') === '1');
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [folderColor, setFolderColor] = useState('#2B4C7E');

  const [renameTarget, setRenameTarget] = useState<Notebook | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Notebook | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        view,
        sortBy,
        sortOrder,
        ...(selectedFolderId ? { folderId: String(selectedFolderId) } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      const [nbRes, folderRes] = await Promise.all([
        api.get<Notebook[]>(`/notebooks?${qs.toString()}`),
        api.get<Folder[]>('/folders'),
      ]);
      setNotebooks(nbRes.data);
      setFolders(folderRes.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load notebooks');
    } finally {
      setLoading(false);
    }
  }, [view, sortBy, sortOrder, selectedFolderId, search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = notebooks.findIndex((n) => n.id === active.id);
    const newIndex = notebooks.findIndex((n) => n.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(notebooks, oldIndex, newIndex);
    setNotebooks(reordered);
    try {
      await api.post('/notebooks/reorder', {
        items: reordered.map((nb, idx) => ({ id: nb.id, sortOrder: idx })),
      });
    } catch {
      void loadData();
    }
  };

  const createFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderName.trim()) return;
    try {
      await api.post('/folders', { name: folderName.trim(), color: folderColor });
      setFolderName('');
      setFolderModalOpen(false);
      toast.success('Folder created');
      void loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create folder');
    }
  };

  const deleteFolder = async (id: number) => {
    await api.delete(`/folders/${id}`);
    if (selectedFolderId === id) setSelectedFolderId(null);
    toast.success('Folder deleted');
    void loadData();
  };

  const viewTitles: Record<string, string> = {
    all: 'My Notebooks',
    recent: 'Recent Notebooks',
    favorites: 'Favorite Notebooks',
    shared: 'Shared with Me',
    archived: 'Archived Notebooks',
    trashed: 'Trash',
  };

  return (
    <AppShell onCreateNotebook={() => setCreateOpen(true)}>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-serif text-2xl font-semibold">{viewTitles[view] || 'Notebooks'}</h1>
            <p className="text-sm text-muted-foreground">
              Drag cards to reorder, organize in folders, or switch between grid and list views.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => setFolderModalOpen(true)}>
              <FolderPlus className="h-4 w-4" /> New Folder
            </Button>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> New Notebook
            </Button>
          </div>
        </div>

        {/* Folders Strip */}
        {folders.length > 0 && view === 'all' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSelectedFolderId(null)}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                selectedFolderId === null
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border bg-card hover:bg-accent'
              )}
            >
              All Folders
            </button>
            {folders.map((folder) => (
              <div
                key={folder.id}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  selectedFolderId === folder.id
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-card hover:bg-accent'
                )}
              >
                <button
                  onClick={() => setSelectedFolderId(folder.id)}
                  className="inline-flex items-center gap-1.5"
                >
                  <FolderIcon className="h-3.5 w-3.5" style={{ color: folder.color }} />
                  <span>{folder.name}</span>
                  <span className="text-muted-foreground">({folder._count?.notebooks ?? 0})</span>
                </button>
                <button
                  onClick={() => void deleteFolder(folder.id)}
                  className="ml-1 text-muted-foreground hover:text-destructive"
                  title="Delete folder"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Filters & View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter notebooks by title or description..."
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [by, ord] = e.target.value.split(':') as [typeof sortBy, typeof sortOrder];
                setSortBy(by);
                setSortOrder(ord);
              }}
              className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs font-medium"
            >
              <option value="lastEditedAt:desc">Last Edited (Newest)</option>
              <option value="createdAt:desc">Created (Newest)</option>
              <option value="title:asc">Title (A–Z)</option>
              <option value="sortOrder:asc">Custom Order</option>
            </select>

            <div className="flex rounded-lg border border-border p-0.5">
              <button
                onClick={() => setViewMode('grid')}
                className={cn(
                  'rounded-md p-1.5',
                  viewMode === 'grid' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                )}
                aria-label="Grid view"
              >
                <Grid className="h-4 w-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={cn(
                  'rounded-md p-1.5',
                  viewMode === 'list' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                )}
                aria-label="List view"
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Notebook List / Grid */}
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-56 w-full rounded-2xl" />
            ))}
          </div>
        ) : notebooks.length === 0 ? (
          <Card className="p-12 text-center">
            <p className="font-medium">No notebooks found in this view.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {view === 'trashed'
                ? 'Your trash is clean.'
                : 'Create a new notebook or adjust your filters.'}
            </p>
            {view !== 'trashed' && (
              <Button className="mt-4" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" /> Create Notebook
              </Button>
            )}
          </Card>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => void handleDragEnd(e)}>
            <SortableContext items={notebooks.map((n) => n.id)} strategy={rectSortingStrategy}>
              <div
                className={cn(
                  viewMode === 'grid'
                    ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                    : 'flex flex-col gap-2.5'
                )}
              >
                {notebooks.map((nb) => (
                  <SortableNotebookItem key={nb.id} notebook={nb} viewMode={viewMode}>
                    <NotebookCard
                      notebook={nb}
                      viewMode={viewMode}
                      onToggleFavorite={(item) =>
                        void api
                          .patch(`/notebooks/${item.id}`, { isFavorite: !item.isFavorite })
                          .then(() => loadData())
                      }
                      onRename={(item) => {
                        setRenameTarget(item);
                        setRenameTitle(item.title);
                      }}
                      onDuplicate={(item) =>
                        void api
                          .post(`/notebooks/${item.id}/duplicate`, {})
                          .then(() => {
                            toast.success('Duplicated');
                            void loadData();
                          })
                      }
                      onArchive={(item) =>
                        void api
                          .patch(`/notebooks/${item.id}`, { isArchived: !item.isArchived })
                          .then(() => {
                            toast.success(item.isArchived ? 'Unarchived' : 'Archived');
                            void loadData();
                          })
                      }
                      onRestore={(item) =>
                        void api.post(`/notebooks/${item.id}/restore`, {}).then(() => {
                          toast.success('Notebook restored');
                          void loadData();
                        })
                      }
                      onTrashOrDelete={(item) => setDeleteTarget(item)}
                    />
                  </SortableNotebookItem>
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>

      <CreateNotebookModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        folders={folders}
        onCreated={(nb) => router.push(`/notebooks/${nb.id}`)}
      />

      <Modal
        open={folderModalOpen}
        onClose={() => setFolderModalOpen(false)}
        title="Create Folder"
        maxWidth="sm"
      >
        <form onSubmit={(e) => void createFolder(e)} className="space-y-4">
          <Input
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            placeholder="e.g., Semester 4, Client Projects"
            required
          />
          <div className="flex items-center gap-2">
            {['#2B4C7E', '#0F766E', '#B45309', '#7C3AED', '#BE123C'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setFolderColor(c)}
                className={cn(
                  'h-6 w-6 rounded-full border-2',
                  folderColor === c ? 'border-foreground' : 'border-transparent'
                )}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setFolderModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Rename Notebook"
        maxWidth="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!renameTarget || !renameTitle.trim()) return;
            void api
              .patch(`/notebooks/${renameTarget.id}`, { title: renameTitle.trim() })
              .then(() => {
                toast.success('Renamed');
                setRenameTarget(null);
                void loadData();
              });
          }}
          className="space-y-4"
        >
          <Input value={renameTitle} onChange={(e) => setRenameTitle(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button type="submit">Save</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        destructive
        title={deleteTarget?.isTrashed ? 'Permanently Delete Notebook?' : 'Move to Trash?'}
        description={
          deleteTarget?.isTrashed
            ? `This permanently deletes "${deleteTarget.title}" and all its pages.`
            : `"${deleteTarget?.title}" will be moved to Trash and can be restored anytime.`
        }
        confirmLabel={deleteTarget?.isTrashed ? 'Delete Forever' : 'Move to Trash'}
        onConfirm={async () => {
          if (!deleteTarget) return;
          if (deleteTarget.isTrashed) {
            await api.delete(`/notebooks/${deleteTarget.id}`);
            toast.success('Notebook permanently deleted');
          } else {
            await api.post(`/notebooks/${deleteTarget.id}/trash`, {});
            toast.success('Moved to trash');
          }
          setDeleteTarget(null);
          void loadData();
        }}
      />
    </AppShell>
  );
}

export default function NotebooksPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Loading notebooks...</div>}>
      <NotebooksInner />
    </Suspense>
  );
}
