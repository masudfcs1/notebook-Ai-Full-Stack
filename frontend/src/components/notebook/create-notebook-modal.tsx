'use client';

import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Sparkles, Check } from 'lucide-react';
import { api } from '@/services/api';
import { Folder, Notebook, PageTemplate } from '@/types/inkfolio';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { TemplatePatternSvg } from './template-preview';
import { cn } from '@/lib/utils';

const COVER_COLORS = [
  '#2B4C7E',
  '#1E3A2F',
  '#7C2D12',
  '#4C1D95',
  '#1F2937',
  '#0F766E',
  '#9F1239',
  '#B45309',
];

const PAPER_BGS = [
  { label: 'Warm Paper', hex: '#FAF8F4' },
  { label: 'Pure White', hex: '#FFFFFF' },
  { label: 'Cream Ivory', hex: '#FDF9F2' },
  { label: 'Mint Studio', hex: '#F4F7F5' },
  { label: 'Cool Slate', hex: '#F8FAFC' },
];

interface CreateNotebookModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (notebook: Notebook) => void;
  folders?: Folder[];
  initialTemplateSlug?: string;
}

export function CreateNotebookModal({
  open,
  onClose,
  onCreated,
  folders = [],
  initialTemplateSlug,
}: CreateNotebookModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [coverColor, setCoverColor] = useState(COVER_COLORS[0]);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [icon, setIcon] = useState('book-open');
  const [pageSize, setPageSize] = useState<'A4' | 'LETTER' | 'A5' | 'INFINITE' | 'WIDESCREEN'>('A4');
  const [defaultPaperBg, setDefaultPaperBg] = useState('#FAF8F4');
  const [defaultTemplateId, setDefaultTemplateId] = useState(initialTemplateSlug || 'blank');
  const [folderId, setFolderId] = useState<string>('');
  const [theme, setTheme] = useState('classic');
  const [templates, setTemplates] = useState<PageTemplate[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialTemplateSlug) setDefaultTemplateId(initialTemplateSlug);
  }, [initialTemplateSlug]);

  useEffect(() => {
    if (!open) return;
    api
      .get<PageTemplate[]>('/templates')
      .then((res) => setTemplates(res.data))
      .catch(() => undefined);
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Please enter a notebook title');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post<Notebook>('/notebooks', {
        title: title.trim(),
        description: description.trim() || undefined,
        coverColor,
        icon,
        pageSize,
        defaultTemplateId,
        defaultPaperBg,
        theme,
        folderId: folderId ? Number(folderId) : null,
      });
      let created = res.data;
      if (coverFile) {
        const form = new FormData();
        form.append('cover', coverFile);
        const coverRes = await api.post<Notebook>(`/notebooks/${created.id}/cover`, form);
        created = coverRes.data;
      }
      toast.success('Notebook created');
      setTitle('');
      setDescription('');
      setCoverFile(null);
      setCoverPreview(null);
      onCreated(created);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create notebook');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create New Notebook"
      description="Customize cover, page size, paper surface, and starting template."
      maxWidth="2xl"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        <div className="grid gap-5 md:grid-cols-[180px_1fr]">
          {/* Live Cover Preview */}
          <div className="flex flex-col items-center gap-2">
            <div
              className="relative flex h-56 w-40 flex-col justify-between rounded-r-2xl rounded-l-md p-4 text-white shadow-lg transition-colors overflow-hidden"
              style={{
                backgroundColor: coverColor,
                ...(coverPreview
                  ? {
                      backgroundImage: `linear-gradient(to top, rgba(0,0,0,0.65), rgba(0,0,0,0.15)), url(${coverPreview})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    }
                  : {}),
              }}
            >
              <div className="absolute inset-y-0 left-0 w-3 rounded-l-md bg-black/25" />
              <div className="pl-2 flex items-center justify-between">
                <Sparkles className="h-5 w-5 opacity-80" />
                <span className="text-[10px] uppercase opacity-75">{icon}</span>
              </div>
              <div className="pl-2">
                <p className="font-serif text-base font-semibold leading-snug line-clamp-3">
                  {title || 'Untitled Notebook'}
                </p>
                <p className="mt-1 text-[10px] opacity-75 uppercase tracking-wider">{pageSize}</p>
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {COVER_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setCoverColor(color)}
                  className={cn(
                    'h-5 w-5 rounded-full border-2 transition-transform',
                    coverColor === color ? 'scale-110 border-foreground' : 'border-transparent'
                  )}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
            <label className="mt-1 cursor-pointer rounded-md border border-border px-2.5 py-1 text-[11px] font-medium hover:bg-accent">
              {coverFile ? 'Change Cover Image' : 'Upload Cover Image'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setCoverFile(f);
                    setCoverPreview(URL.createObjectURL(f));
                  }
                }}
              />
            </label>
            <select
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              className="h-7 w-full rounded-md border border-input bg-card px-2 text-[11px]"
              aria-label="Notebook icon"
            >
              <option value="book-open">Icon: Book</option>
              <option value="graduation-cap">Icon: Academic</option>
              <option value="sparkles">Icon: AI Research</option>
              <option value="flask">Icon: Lab & Science</option>
              <option value="briefcase">Icon: Work & Business</option>
              <option value="palette">Icon: Creative</option>
            </select>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium">Notebook Title</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., CS229 Machine Learning Lecture Notes"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Description</label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Goals, topics, or research scope..."
                className="min-h-[64px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Page Size</label>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value as typeof pageSize)}
                  className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm"
                >
                  <option value="A4">A4 Document</option>
                  <option value="LETTER">US Letter</option>
                  <option value="A5">A5 Compact</option>
                  <option value="WIDESCREEN">Widescreen 16:9</option>
                  <option value="INFINITE">Infinite Canvas</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Folder</label>
                <select
                  value={folderId}
                  onChange={(e) => setFolderId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm"
                >
                  <option value="">No Folder</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Paper Background</label>
                <div className="flex items-center gap-2 pt-1">
                  {PAPER_BGS.map((bg) => (
                    <button
                      key={bg.hex}
                      type="button"
                      title={bg.label}
                      onClick={() => setDefaultPaperBg(bg.hex)}
                      className={cn(
                        'h-6 w-6 rounded-full border transition-transform',
                        defaultPaperBg === bg.hex
                          ? 'ring-2 ring-primary scale-110'
                          : 'border-border'
                      )}
                      style={{ backgroundColor: bg.hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Notebook Theme</label>
                <select
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm"
                >
                  <option value="classic">Classic Editorial</option>
                  <option value="minimal">Minimalist Clean</option>
                  <option value="academic">Academic Journal</option>
                  <option value="studio">Creative Studio</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div>
          <label className="mb-2 block text-xs font-medium">
            Starting Page Template ({templates.length} available)
          </label>
          <div className="grid max-h-44 grid-cols-3 gap-2 overflow-y-auto rounded-xl border border-border p-2 sm:grid-cols-4">
            {templates.map((tpl) => {
              const selected = defaultTemplateId === tpl.slug;
              return (
                <button
                  key={tpl.slug}
                  type="button"
                  onClick={() => {
                    setDefaultTemplateId(tpl.slug);
                    setDefaultPaperBg(tpl.paperBg);
                  }}
                  className={cn(
                    'group relative flex flex-col overflow-hidden rounded-lg border p-1.5 text-left transition-all',
                    selected
                      ? 'border-primary bg-primary/5 ring-1 ring-primary'
                      : 'border-border hover:border-primary/40'
                  )}
                >
                  <TemplatePatternSvg
                    patternType={tpl.patternType}
                    paperBg={tpl.paperBg}
                    compact
                    className="h-14 w-full rounded border border-border/60"
                  />
                  <span className="mt-1 truncate text-[11px] font-medium">{tpl.name}</span>
                  {selected && (
                    <span className="absolute right-2 top-2 rounded-full bg-primary p-0.5 text-white">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Creating...' : 'Create Notebook'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
