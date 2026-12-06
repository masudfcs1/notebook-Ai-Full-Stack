'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Eye, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '@/services/api';
import { useAppSelector } from '@/store/store';
import { PageTemplate } from '@/types/inkfolio';
import { AppShell } from '@/components/layout/app-shell';
import { TemplatePatternSvg } from '@/components/notebook/template-preview';
import { CreateNotebookModal } from '@/components/notebook/create-notebook-modal';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Badge, Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/lib/utils';

function TemplatesInner() {
  const router = useRouter();
  const { user } = useAppSelector((s) => s.auth);
  const [templates, setTemplates] = useState<PageTemplate[]>([]);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [previewTpl, setPreviewTpl] = useState<PageTemplate | null>(null);
  const [createNbSlug, setCreateNbSlug] = useState<string | null>(null);
  const [customModalOpen, setCustomModalOpen] = useState(false);

  const [customName, setCustomName] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customPattern, setCustomPattern] = useState('dots');
  const [customBg, setCustomBg] = useState('#FAF8F4');

  const loadTemplates = () => {
    api
      .get<PageTemplate[]>('/templates')
      .then((res) => setTemplates(res.data))
      .catch(() => toast.error('Failed to load templates'));
  };

  useEffect(() => {
    loadTemplates();
  }, []);

  const categories = ['All', ...Array.from(new Set(templates.map((t) => t.category)))];

  const filtered = templates.filter((t) => {
    const matchCat = category === 'All' || t.category === category;
    const matchSearch =
      !search.trim() ||
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.description.toLowerCase().includes(search.toLowerCase()) ||
      t.category.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const handleSaveCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    try {
      await api.post('/templates', {
        name: customName.trim(),
        category: 'Custom',
        description: customDesc.trim(),
        patternType: customPattern,
        paperBg: customBg,
      });
      toast.success('Custom template saved');
      setCustomName('');
      setCustomDesc('');
      setCustomModalOpen(false);
      loadTemplates();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save template');
    }
  };

  return (
    <AppShell allowGuest>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-serif text-2xl font-semibold">Page Template Studio</h1>
            <p className="text-sm text-muted-foreground">
              {templates.length} professional templates across study, engineering, music, planning, and custom layouts.
            </p>
          </div>
          <Button
            onClick={() => {
              if (!user) {
                router.push('/login');
                return;
              }
              setCustomModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> Save Custom Template
          </Button>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search 50+ templates..."
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  category === cat
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card hover:bg-accent'
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {filtered.map((tpl) => (
            <Card key={tpl.slug} className="group flex flex-col overflow-hidden p-3 transition-all hover:border-primary/40 hover:shadow-md">
              <div className="relative overflow-hidden rounded-xl border border-border">
                <TemplatePatternSvg
                  patternType={tpl.patternType}
                  paperBg={tpl.paperBg}
                  compact
                  className="h-40 w-full"
                />
                <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                  <Button size="sm" variant="secondary" onClick={() => setPreviewTpl(tpl)}>
                    <Eye className="h-3.5 w-3.5" /> Preview
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      if (!user) {
                        router.push('/login');
                        return;
                      }
                      setCreateNbSlug(tpl.slug);
                    }}
                  >
                    Use
                  </Button>
                </div>
              </div>
              <div className="mt-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold">{tpl.name}</h3>
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                    {tpl.description}
                  </p>
                </div>
                {!tpl.isSystem && (
                  <button
                    onClick={() =>
                      void api.delete(`/templates/${tpl.id}`).then(() => {
                        toast.success('Template deleted');
                        loadTemplates();
                      })
                    }
                    className="rounded p-1 text-muted-foreground hover:text-destructive"
                    title="Delete custom template"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="mt-2 pt-2 border-t border-border/60 flex items-center justify-between">
                <Badge variant="secondary" className="text-[10px]">
                  {tpl.category}
                </Badge>
                <button
                  onClick={() => {
                    if (!user) {
                      router.push('/login');
                      return;
                    }
                    setCreateNbSlug(tpl.slug);
                  }}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Create Notebook →
                </button>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* Preview Modal */}
      <Modal
        open={Boolean(previewTpl)}
        onClose={() => setPreviewTpl(null)}
        title={previewTpl?.name}
        description={previewTpl?.description}
        maxWidth="xl"
      >
        {previewTpl && (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-border shadow-inner">
              <TemplatePatternSvg
                patternType={previewTpl.patternType}
                paperBg={previewTpl.paperBg}
                className="h-[420px] w-full"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPreviewTpl(null)}>
                Close
              </Button>
              <Button
                onClick={() => {
                  const slug = previewTpl.slug;
                  setPreviewTpl(null);
                  if (!user) {
                    router.push('/login');
                    return;
                  }
                  setCreateNbSlug(slug);
                }}
              >
                Create Notebook with Template
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <CreateNotebookModal
        open={Boolean(createNbSlug)}
        onClose={() => setCreateNbSlug(null)}
        initialTemplateSlug={createNbSlug || undefined}
        onCreated={(nb) => router.push(`/notebooks/${nb.id}`)}
      />

      <Modal
        open={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        title="Save Custom Page Template"
        maxWidth="md"
      >
        <form onSubmit={(e) => void handleSaveCustom(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Template Name</label>
            <Input
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="e.g., Weekly Architecture Review"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Description</label>
            <Textarea
              value={customDesc}
              onChange={(e) => setCustomDesc(e.target.value)}
              placeholder="How this layout is structured..."
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Paper Pattern</label>
              <select
                value={customPattern}
                onChange={(e) => setCustomPattern(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm"
              >
                <option value="blank">Blank</option>
                <option value="ruled">Ruled Lines</option>
                <option value="college-ruled">College Ruled</option>
                <option value="dots">Dot Grid</option>
                <option value="grid">Square Grid</option>
                <option value="cornell">Cornell Notes</option>
                <option value="engineering-grid">Engineering Grid</option>
                <option value="isometric">Isometric Grid</option>
                <option value="music-staff">Music Staff</option>
                <option value="kanban">Kanban Columns</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Paper Tint</label>
              <Input
                type="color"
                value={customBg}
                onChange={(e) => setCustomBg(e.target.value)}
                className="h-9 p-1"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCustomModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Template</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

export default function TemplatesPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Loading templates...</div>}>
      <TemplatesInner />
    </Suspense>
  );
}
