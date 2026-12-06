'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  FileText,
  Globe,
  Layers,
  Mic,
  Search,
  Settings,
  Sparkles,
  CheckSquare,
  X,
} from 'lucide-react';
import { api } from '@/services/api';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { setCommandPaletteOpen } from '@/store/uiSlice';

interface SearchResults {
  notebooks: Array<{ id: number; title: string; description: string | null }>;
  pages: Array<{ id: number; notebookId: number; title: string; pageNumber: number; notebook: { title: string } }>;
  documents: Array<{ id: number; title: string; pageCount: number }>;
  voiceNotes: Array<{ id: number; title: string }>;
  researchSessions: Array<{ id: number; query: string }>;
  tasks: Array<{ id: number; title: string; status: string }>;
}

export function CommandPalette() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const open = useAppSelector((s) => s.ui.commandPaletteOpen);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        dispatch(setCommandPaletteOpen(!open));
      } else if (e.key === 'Escape' && open) {
        dispatch(setCommandPaletteOpen(false));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, dispatch]);

  useEffect(() => {
    if (!open || !query.trim()) {
      setResults(null);
      return;
    }
    const timer = setTimeout(() => {
      setLoading(true);
      api
        .get<SearchResults>(`/search?q=${encodeURIComponent(query.trim())}`)
        .then((res) => setResults(res.data))
        .catch(() => setResults(null))
        .finally(() => setLoading(false));
    }, 220);
    return () => clearTimeout(timer);
  }, [query, open]);

  if (!open) return null;

  const go = (href: string) => {
    dispatch(setCommandPaletteOpen(false));
    setQuery('');
    router.push(href);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-[12vh] px-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) dispatch(setCommandPaletteOpen(false));
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notebooks, pages, PDFs, transcripts, tasks, or jump to a workspace..."
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <button
            onClick={() => dispatch(setCommandPaletteOpen(false))}
            className="rounded-md p-1 text-muted-foreground hover:bg-accent"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
          {!query.trim() && (
            <div>
              <p className="px-2 pb-1.5 text-xs font-medium text-muted-foreground">
                Quick Navigation
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { label: 'Dashboard Home', href: '/', icon: Sparkles },
                  { label: 'My Notebooks', href: '/notebooks', icon: BookOpen },
                  { label: 'Template Gallery (50+)', href: '/templates', icon: Layers },
                  { label: 'Documents & PDFs', href: '/documents', icon: FileText },
                  { label: 'AI Web Research', href: '/research', icon: Globe },
                  { label: 'Tasks & Automations', href: '/automations', icon: CheckSquare },
                  { label: 'Study Studio', href: '/study', icon: Mic },
                  { label: 'Settings & Preferences', href: '/settings', icon: Settings },
                ].map((item) => (
                  <button
                    key={item.href}
                    onClick={() => go(item.href)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent"
                  >
                    <item.icon className="h-4 w-4 text-primary" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {loading && (
            <p className="px-3 py-4 text-sm text-muted-foreground">Searching workspace...</p>
          )}

          {results && (
            <div className="space-y-3">
              {results.notebooks.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-xs font-semibold text-muted-foreground">Notebooks</p>
                  {results.notebooks.map((nb) => (
                    <button
                      key={nb.id}
                      onClick={() => go(`/notebooks/${nb.id}`)}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent"
                    >
                      <BookOpen className="h-4 w-4 text-primary" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{nb.title}</div>
                        {nb.description && (
                          <div className="truncate text-xs text-muted-foreground">
                            {nb.description}
                          </div>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {results.pages.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-xs font-semibold text-muted-foreground">Pages</p>
                  {results.pages.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => go(`/notebooks/${p.notebookId}?page=${p.id}`)}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-accent"
                    >
                      <span className="truncate font-medium">{p.title}</span>
                      <span className="text-xs text-muted-foreground">
                        {p.notebook.title} • p.{p.pageNumber}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.documents.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-xs font-semibold text-muted-foreground">Documents</p>
                  {results.documents.map((doc) => (
                    <button
                      key={doc.id}
                      onClick={() => go(`/documents?id=${doc.id}`)}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-accent"
                    >
                      <span className="flex items-center gap-2 truncate font-medium">
                        <FileText className="h-4 w-4 text-amber-600" />
                        {doc.title}
                      </span>
                      <span className="text-xs text-muted-foreground">{doc.pageCount} pages</span>
                    </button>
                  ))}
                </div>
              )}

              {results.researchSessions.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-xs font-semibold text-muted-foreground">
                    Web Research
                  </p>
                  {results.researchSessions.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => go(`/research?id=${r.id}`)}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent"
                    >
                      <Globe className="h-4 w-4 text-emerald-600" />
                      <span className="truncate">{r.query}</span>
                    </button>
                  ))}
                </div>
              )}

              {results.notebooks.length === 0 &&
                results.pages.length === 0 &&
                results.documents.length === 0 &&
                results.researchSessions.length === 0 &&
                results.tasks.length === 0 && (
                  <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                    No matching items found for &ldquo;{query}&rdquo;.
                  </p>
                )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
