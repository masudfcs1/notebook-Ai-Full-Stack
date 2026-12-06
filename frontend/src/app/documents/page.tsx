'use client';

import React, { useEffect, useRef, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  BookPlus,
  ChevronLeft,
  ChevronRight,
  FileText,
  FileUp,
  Highlighter,
  MessageSquare,
  Pen,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  Underline,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api } from '@/services/api';
import { cn, formatBytes, resolveAssetUrl } from '@/lib/utils';
import { DocumentAnnotation, InkfolioDocument, Notebook } from '@/types/inkfolio';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge, Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';

function DocumentsInner() {
  const searchParams = useSearchParams();
  const [docs, setDocs] = useState<InkfolioDocument[]>([]);
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [activeDoc, setActiveDoc] = useState<InkfolioDocument | null>(null);
  const [search, setSearch] = useState('');
  const [pdfSearch, setPdfSearch] = useState('');
  const [uploading, setUploading] = useState(false);

  // PDF.js state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pdfNumPages, setPdfNumPages] = useState(1);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfZoom, setPdfZoom] = useState(1.2);
  const [annoTool, setAnnoTool] = useState<
    'none' | 'highlight' | 'underline' | 'comment' | 'sticky' | 'drawing'
  >('none');

  // AI Summarize state
  const [aiMode, setAiMode] = useState<
    'full' | 'key_points' | 'definitions' | 'action_items' | 'study_notes' | 'qa' | 'executive'
  >('full');
  const [summarizing, setSummarizing] = useState(false);
  const [insertModalOpen, setInsertModalOpen] = useState(false);
  const [targetNotebookId, setTargetNotebookId] = useState<string>('');

  const loadDocs = async () => {
    try {
      const [docRes, nbRes] = await Promise.all([
        api.get<InkfolioDocument[]>('/documents'),
        api.get<Notebook[]>('/notebooks?view=all&limit=50'),
      ]);
      setDocs(docRes.data);
      setNotebooks(nbRes.data);
      if (nbRes.data.length > 0 && !targetNotebookId) {
        setTargetNotebookId(String(nbRes.data[0].id));
      }
      const requestedId = searchParams.get('id');
      if (requestedId) {
        const found = docRes.data.find((d) => d.id === Number(requestedId));
        if (found) setActiveDoc(found);
      } else if (!activeDoc && docRes.data.length > 0) {
        setActiveDoc(docRes.data[0]);
      }
    } catch {
      toast.error('Failed to load document library');
    }
  };

  useEffect(() => {
    void loadDocs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Render PDF page via pdfjs-dist
  useEffect(() => {
    if (!activeDoc || activeDoc.mimeType !== 'application/pdf') return;
    let cancelled = false;

    const renderPdf = async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;
        const url = resolveAssetUrl(activeDoc.fileUrl);
        if (!url) return;
        const loadingTask = pdfjs.getDocument({ url, withCredentials: true });
        const pdf = await loadingTask.promise;
        if (cancelled) return;
        setPdfNumPages(pdf.numPages);
        const page = await pdf.getPage(Math.min(pdfPage, pdf.numPages));
        if (cancelled) return;

        const viewport = page.getViewport({ scale: pdfZoom });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: ctx, viewport }).promise;
      } catch {
        // Ignore transient PDF.js cancel/load errors
      }
    };

    void renderPdf();
    return () => {
      cancelled = true;
    };
  }, [activeDoc, pdfPage, pdfZoom]);

  const handleUpload = async (file: File) => {
    setUploading(true);
    const form = new FormData();
    form.append('file', file);
    try {
      const res = await api.post<InkfolioDocument>('/documents/upload', form);
      toast.success(`Uploaded "${res.data.title}"`);
      setDocs((prev) => [res.data, ...prev]);
      setActiveDoc(res.data);
      setPdfPage(1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const addAnnotationAt = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (!activeDoc || annoTool === 'none') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    let text: string | undefined;
    if (annoTool === 'comment' || annoTool === 'sticky') {
      const entered = window.prompt(
        annoTool === 'comment' ? 'Enter PDF comment:' : 'Enter sticky annotation:'
      );
      if (!entered?.trim()) return;
      text = entered.trim();
    }

    const newAnno: DocumentAnnotation = {
      id: `anno-${Date.now()}`,
      page: pdfPage,
      type: annoTool,
      color:
        annoTool === 'highlight'
          ? 'rgba(254, 240, 138, 0.55)'
          : annoTool === 'underline'
            ? '#2563EB'
            : annoTool === 'sticky'
              ? '#FEF08A'
              : '#F97316',
      x,
      y,
      width: annoTool === 'highlight' || annoTool === 'underline' ? 160 : undefined,
      height: annoTool === 'highlight' ? 22 : undefined,
      text,
      createdAt: new Date().toISOString(),
    };

    const nextAnnotations = [...(activeDoc.annotations || []), newAnno];
    setActiveDoc({ ...activeDoc, annotations: nextAnnotations });
    await api.patch(`/documents/${activeDoc.id}`, { annotations: nextAnnotations });
    toast.success('Annotation saved');
  };

  const handleSummarize = async () => {
    if (!activeDoc) return;
    setSummarizing(true);
    try {
      const res = await api.post<{ document: InkfolioDocument; analysis: string }>(
        `/documents/${activeDoc.id}/summarize`,
        { mode: aiMode }
      );
      setActiveDoc(res.data.document);
      setDocs((prev) => prev.map((d) => (d.id === activeDoc.id ? res.data.document : d)));
      toast.success('AI document analysis ready');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Summarization failed');
    } finally {
      setSummarizing(false);
    }
  };

  const handleInsertIntoNotebook = async () => {
    if (!activeDoc || !targetNotebookId) return;
    try {
      await api.post(`/documents/${activeDoc.id}/insert-to-notebook`, {
        notebookId: Number(targetNotebookId),
        includeSummary: true,
        includeExtractedText: true,
      });
      toast.success('Document inserted into notebook!');
      setInsertModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Insert failed');
    }
  };

  const filteredDocs = docs.filter(
    (d) =>
      !search.trim() ||
      d.title.toLowerCase().includes(search.toLowerCase()) ||
      d.extractedText.toLowerCase().includes(search.toLowerCase())
  );

  const pageAnnotations = (activeDoc?.annotations || []).filter((a) => a.page === pdfPage);

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-serif text-2xl font-semibold">Documents & PDF Studio</h1>
            <p className="text-sm text-muted-foreground">
              Upload PDFs, documents, and images — annotate pages, extract text, and summarize with AI.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90">
            <FileUp className="h-4 w-4" />
            {uploading ? 'Uploading...' : 'Upload PDF / Document'}
            <input
              type="file"
              accept=".pdf,.doc,.docx,.txt,image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUpload(f);
              }}
            />
          </label>
        </div>

        <div className="grid gap-5 lg:grid-cols-[290px_1fr_340px]">
          {/* Library List */}
          <Card className="flex h-[75vh] flex-col p-3 space-y-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search library..."
                className="h-8 pl-8 text-xs"
              />
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) void handleUpload(f);
              }}
              className="rounded-xl border border-dashed border-border p-3 text-center text-[11px] text-muted-foreground"
            >
              Drag & drop PDF or image here
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5">
              {filteredDocs.map((doc) => (
                <div
                  key={doc.id}
                  onClick={() => {
                    setActiveDoc(doc);
                    setPdfPage(1);
                  }}
                  className={cn(
                    'group flex cursor-pointer items-start justify-between gap-2 rounded-xl border p-2.5 text-xs transition-colors',
                    activeDoc?.id === doc.id
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:bg-accent'
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span className="truncate font-semibold">{doc.title}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {doc.pageCount}p • {formatBytes(doc.sizeBytes)}
                    </p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void api.delete(`/documents/${doc.id}`).then(() => {
                        setDocs((prev) => prev.filter((x) => x.id !== doc.id));
                        if (activeDoc?.id === doc.id) setActiveDoc(null);
                        toast.success('Document deleted');
                      });
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {filteredDocs.length === 0 && (
                <p className="py-8 text-center text-xs text-muted-foreground">No documents yet.</p>
              )}
            </div>
          </Card>

          {/* Center PDF / Document Viewer + Annotations */}
          <Card className="flex h-[75vh] flex-col overflow-hidden">
            {activeDoc ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2 text-xs">
                  <div className="flex items-center gap-1">
                    {[
                      { id: 'highlight', icon: Highlighter, label: 'Highlight' },
                      { id: 'underline', icon: Underline, label: 'Underline' },
                      { id: 'comment', icon: MessageSquare, label: 'Comment' },
                      { id: 'sticky', icon: StickyNote, label: 'Sticky' },
                      { id: 'drawing', icon: Pen, label: 'Marker' },
                    ].map((tool) => (
                      <button
                        key={tool.id}
                        onClick={() =>
                          setAnnoTool((prev) =>
                            prev === tool.id ? 'none' : (tool.id as typeof annoTool)
                          )
                        }
                        title={`Click PDF to add ${tool.label}`}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium',
                          annoTool === tool.id
                            ? 'bg-primary text-primary-foreground'
                            : 'hover:bg-accent text-muted-foreground'
                        )}
                      >
                        <tool.icon className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{tool.label}</span>
                      </button>
                    ))}
                  </div>

                  {activeDoc.mimeType === 'application/pdf' && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        disabled={pdfPage <= 1}
                        onClick={() => setPdfPage((p) => p - 1)}
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                      <span className="font-mono">
                        {pdfPage}/{pdfNumPages}
                      </span>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        disabled={pdfPage >= pdfNumPages}
                        onClick={() => setPdfPage((p) => p + 1)}
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                      <button
                        onClick={() => setPdfZoom((z) => Math.max(0.6, z - 0.15))}
                        className="p-1 text-muted-foreground hover:text-foreground"
                      >
                        <ZoomOut className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setPdfZoom((z) => Math.min(2.2, z + 0.15))}
                        className="p-1 text-muted-foreground hover:text-foreground"
                      >
                        <ZoomIn className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-auto bg-muted/50 p-4 flex justify-center">
                  {activeDoc.mimeType === 'application/pdf' ? (
                    <div
                      onClick={(e) => void addAnnotationAt(e)}
                      className={cn(
                        'relative inline-block shadow-lg bg-white',
                        annoTool !== 'none' && 'cursor-crosshair'
                      )}
                    >
                      <canvas ref={canvasRef} />
                      {pageAnnotations.map((a) => (
                        <div
                          key={a.id}
                          style={{
                            left: a.x,
                            top: a.y,
                            width: a.width,
                            height: a.height,
                            backgroundColor:
                              a.type === 'highlight' || a.type === 'sticky' ? a.color : undefined,
                            borderBottom:
                              a.type === 'underline' ? `2px solid ${a.color}` : undefined,
                          }}
                          className={cn(
                            'absolute',
                            a.type === 'sticky' &&
                              'max-w-[160px] rounded-lg border border-amber-400 p-2 text-[11px] text-slate-900 shadow-md',
                            a.type === 'comment' &&
                              'rounded-full bg-orange-500 px-2 py-0.5 text-[10px] font-medium text-white shadow'
                          )}
                          title={a.text}
                        >
                          {a.type === 'sticky' || a.type === 'comment' ? a.text : null}
                        </div>
                      ))}
                    </div>
                  ) : activeDoc.mimeType.startsWith('image/') ? (
                    <img
                      src={resolveAssetUrl(activeDoc.fileUrl)}
                      alt={activeDoc.title}
                      className="max-h-full rounded-xl object-contain shadow"
                    />
                  ) : (
                    <div className="w-full max-w-2xl rounded-xl bg-card p-6 text-sm whitespace-pre-wrap">
                      {activeDoc.extractedText || 'No preview available for this file type.'}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-muted-foreground">
                <FileText className="h-10 w-10 opacity-40" />
                <p className="mt-2 text-sm">Select or upload a document to inspect and annotate.</p>
              </div>
            )}
          </Card>

          {/* Right AI Intelligence & Text Search Panel */}
          <Card className="flex h-[75vh] flex-col p-4 space-y-4 overflow-y-auto">
            {activeDoc ? (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-sm flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-primary" /> AI Document Studio
                  </h2>
                  <Button size="sm" variant="outline" onClick={() => setInsertModalOpen(true)}>
                    <BookPlus className="h-3.5 w-3.5" /> To Notebook
                  </Button>
                </div>

                <div className="space-y-2">
                  <select
                    value={aiMode}
                    onChange={(e) => setAiMode(e.target.value as typeof aiMode)}
                    className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs font-medium"
                  >
                    <option value="full">Summarize Entire Document</option>
                    <option value="executive">Executive Summary</option>
                    <option value="key_points">Extract Key Points</option>
                    <option value="definitions">Important Definitions</option>
                    <option value="action_items">Extract Action Items</option>
                    <option value="study_notes">Generate Study Notes</option>
                    <option value="qa">Generate Q &amp; A</option>
                  </select>
                  <Button className="w-full" size="sm" disabled={summarizing} onClick={() => void handleSummarize()}>
                    {summarizing ? 'Analyzing PDF...' : 'Run AI Analysis'}
                  </Button>
                </div>

                {activeDoc.summary && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-muted-foreground">AI Output</p>
                    <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
                      {activeDoc.summary}
                    </div>
                  </div>
                )}

                <div className="space-y-2 border-t border-border pt-3">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Search Extracted Text
                  </p>
                  <Input
                    value={pdfSearch}
                    onChange={(e) => setPdfSearch(e.target.value)}
                    placeholder="Find phrase in document..."
                    className="h-8 text-xs"
                  />
                  <div className="max-h-48 overflow-y-auto rounded-lg bg-muted/30 p-2.5 text-[11px] text-muted-foreground whitespace-pre-wrap">
                    {pdfSearch.trim()
                      ? activeDoc.extractedText
                          .split('\n')
                          .filter((line) =>
                            line.toLowerCase().includes(pdfSearch.toLowerCase())
                          )
                          .slice(0, 12)
                          .join('\n') || 'No matches found.'
                      : activeDoc.extractedText.slice(0, 1500) ||
                        'No extractable text layer found.'}
                  </div>
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                Upload a PDF to unlock AI summaries, Q&amp;A, and text extraction.
              </p>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={insertModalOpen}
        onClose={() => setInsertModalOpen(false)}
        title="Insert Document into Notebook"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <select
            value={targetNotebookId}
            onChange={(e) => setTargetNotebookId(e.target.value)}
            className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm"
          >
            {notebooks.map((nb) => (
              <option key={nb.id} value={nb.id}>
                {nb.title}
              </option>
            ))}
          </select>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setInsertModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void handleInsertIntoNotebook()}>Insert Page</Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}

export default function DocumentsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Loading documents...</div>}>
      <DocumentsInner />
    </Suspense>
  );
}
