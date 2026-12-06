'use client';

import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Copy, Download, Link2, Trash2, UserPlus } from 'lucide-react';
import { api } from '@/services/api';
import { resolveAssetUrl } from '@/lib/utils';
import { ExportJob, NotebookPage, NotebookShare } from '@/types/inkfolio';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/card';

export function ShareNotebookModal({
  open,
  onClose,
  notebookId,
  isOwner,
}: {
  open: boolean;
  onClose: () => void;
  notebookId: number;
  isOwner: boolean;
}) {
  const [shares, setShares] = useState<NotebookShare[]>([]);
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState<'EDITOR' | 'COMMENTER' | 'VIEWER'>('VIEWER');
  const [loading, setLoading] = useState(false);

  const loadShares = () => {
    api
      .get<NotebookShare[]>(`/collaboration/notebooks/${notebookId}/shares`)
      .then((res) => setShares(res.data))
      .catch(() => undefined);
  };

  useEffect(() => {
    if (open) loadShares();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, notebookId]);

  const inviteByEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    try {
      await api.post(`/collaboration/notebooks/${notebookId}/shares`, {
        email: email.trim(),
        permission,
        isPublicLink: false,
      });
      setEmail('');
      toast.success('Collaborator invited');
      loadShares();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to invite');
    } finally {
      setLoading(false);
    }
  };

  const createPublicLink = async () => {
    setLoading(true);
    try {
      const res = await api.post<NotebookShare>(`/collaboration/notebooks/${notebookId}/shares`, {
        permission: 'VIEWER',
        isPublicLink: true,
      });
      if (res.data.shareToken) {
        const url = `${window.location.origin}/shared/${res.data.shareToken}`;
        await navigator.clipboard.writeText(url);
        toast.success('Shareable link created & copied!');
      }
      loadShares();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create link');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Share & Collaborate"
      description="Invite collaborators by email or manage shareable links."
      maxWidth="lg"
    >
      <div className="space-y-5">
        {isOwner && (
          <>
            <form onSubmit={(e) => void inviteByEmail(e)} className="flex flex-wrap gap-2">
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@example.com"
                className="flex-1 min-w-[200px]"
                required
              />
              <select
                value={permission}
                onChange={(e) => setPermission(e.target.value as typeof permission)}
                className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs font-medium"
              >
                <option value="EDITOR">Editor</option>
                <option value="COMMENTER">Commenter</option>
                <option value="VIEWER">Viewer</option>
              </select>
              <Button type="submit" disabled={loading}>
                <UserPlus className="h-4 w-4" /> Invite
              </Button>
            </form>

            <div className="flex items-center justify-between rounded-xl border border-border bg-muted/40 p-3">
              <div className="text-xs">
                <p className="font-semibold">Shareable Link</p>
                <p className="text-muted-foreground">Anyone with the link can view this notebook.</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => void createPublicLink()}>
                <Link2 className="h-3.5 w-3.5" /> Create & Copy Link
              </Button>
            </div>
          </>
        )}

        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">
            Active Shares ({shares.length})
          </p>
          {shares.length === 0 ? (
            <p className="text-xs text-muted-foreground py-3">This notebook is private.</p>
          ) : (
            shares.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-border p-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {s.user?.name || s.user?.email || s.invitedEmail || 'Public Share Link'}
                  </p>
                  {s.shareToken && (
                    <button
                      onClick={() => {
                        const url = `${window.location.origin}/shared/${s.shareToken}`;
                        void navigator.clipboard.writeText(url);
                        toast.success('Link copied');
                      }}
                      className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                    >
                      <Copy className="h-3 w-3" /> Copy link
                    </button>
                  )}
                </div>

                {isOwner ? (
                  <div className="flex items-center gap-2">
                    <select
                      value={s.permission}
                      onChange={(e) =>
                        void api
                          .patch(`/collaboration/shares/${s.id}`, { permission: e.target.value })
                          .then(() => loadShares())
                      }
                      className="h-7 rounded border border-input bg-card px-2 text-xs"
                    >
                      <option value="EDITOR">Editor</option>
                      <option value="COMMENTER">Commenter</option>
                      <option value="VIEWER">Viewer</option>
                    </select>
                    <button
                      onClick={() =>
                        void api.delete(`/collaboration/shares/${s.id}`).then(() => {
                          toast.success('Access revoked');
                          loadShares();
                        })
                      }
                      className="rounded p-1 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <Badge>{s.permission}</Badge>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}

export function ExportNotebookModal({
  open,
  onClose,
  notebookId,
  pages,
  currentPageId,
}: {
  open: boolean;
  onClose: () => void;
  notebookId: number;
  pages: NotebookPage[];
  currentPageId?: number;
}) {
  const [format, setFormat] = useState<'PDF' | 'PNG' | 'JPEG' | 'ZIP'>('PDF');
  const [pageSize, setPageSize] = useState<'A4' | 'LETTER' | 'A5' | 'WIDESCREEN'>('A4');
  const [orientation, setOrientation] = useState<'PORTRAIT' | 'LANDSCAPE'>('PORTRAIT');
  const [quality, setQuality] = useState<'standard' | 'high' | 'print'>('high');
  const [scope, setScope] = useState<'all' | 'current'>('all');
  const [includeAnnotations, setIncludeAnnotations] = useState(true);
  const [includeBackgrounds, setIncludeBackgrounds] = useState(true);
  const [includeImages, setIncludeImages] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [completedJob, setCompletedJob] = useState<ExportJob | null>(null);

  const runExport = async () => {
    setExporting(true);
    setCompletedJob(null);
    try {
      const res = await api.post<ExportJob>(`/exports/notebooks/${notebookId}`, {
        format,
        pageSize,
        orientation,
        quality,
        pageIds: scope === 'current' && currentPageId ? [currentPageId] : undefined,
        includeAnnotations,
        includeBackgrounds,
        includeImages,
      });
      setCompletedJob(res.data);
      toast.success(`${format} export ready!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Export Notebook"
      description="Generate downloadable PDF, image, or ZIP archives via the Notebook AI export engine."
      maxWidth="md"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Format</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as typeof format)}
              className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm"
            >
              <option value="PDF">PDF Document</option>
              <option value="ZIP">ZIP Archive (Pages + JSON)</option>
              <option value="PNG">PNG Image Bundle</option>
              <option value="JPEG">JPEG Image Bundle</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Pages</label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as typeof scope)}
              className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm"
            >
              <option value="all">Full Notebook ({pages.length} pages)</option>
              <option value="current">Current Page Only</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Page Size</label>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(e.target.value as typeof pageSize)}
              className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm"
            >
              <option value="A4">A4</option>
              <option value="LETTER">Letter</option>
              <option value="A5">A5</option>
              <option value="WIDESCREEN">Widescreen</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Orientation & Quality</label>
            <div className="flex gap-1.5">
              <select
                value={orientation}
                onChange={(e) => setOrientation(e.target.value as typeof orientation)}
                className="h-9 flex-1 rounded-lg border border-input bg-card px-2 text-xs"
              >
                <option value="PORTRAIT">Portrait</option>
                <option value="LANDSCAPE">Landscape</option>
              </select>
              <select
                value={quality}
                onChange={(e) => setQuality(e.target.value as typeof quality)}
                className="h-9 flex-1 rounded-lg border border-input bg-card px-2 text-xs"
              >
                <option value="standard">Standard</option>
                <option value="high">High</option>
                <option value="print">Print</option>
              </select>
            </div>
          </div>
        </div>

        <div className="space-y-2 rounded-xl border border-border p-3 text-xs">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={includeAnnotations}
              onChange={(e) => setIncludeAnnotations(e.target.checked)}
            />
            Include ink strokes & sticky notes
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={includeBackgrounds}
              onChange={(e) => setIncludeBackgrounds(e.target.checked)}
            />
            Include paper backgrounds & ruled/grid lines
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={includeImages}
              onChange={(e) => setIncludeImages(e.target.checked)}
            />
            Include embedded images
          </label>
        </div>

        {completedJob?.fileUrl && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
            <span className="font-medium text-emerald-800 dark:text-emerald-200">
              Export ready!
            </span>
            <a
              href={resolveAssetUrl(completedJob.fileUrl)}
              target="_blank"
              rel="noreferrer"
              download
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
            >
              <Download className="h-3.5 w-3.5" /> Download {completedJob.format}
            </a>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button onClick={() => void runExport()} disabled={exporting}>
            {exporting ? 'Rendering Export...' : `Export ${format}`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
