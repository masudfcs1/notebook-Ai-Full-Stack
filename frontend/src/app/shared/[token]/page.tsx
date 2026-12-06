'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { api } from '@/services/api';
import { Notebook } from '@/types/inkfolio';
import { TemplatePatternSvg } from '@/components/notebook/template-preview';
import { Badge, Card } from '@/components/ui/card';

export default function SharedNotebookPage() {
  const params = useParams<{ token: string }>();
  const [data, setData] = useState<{ notebook: Notebook; permission: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.token) return;
    api
      .get<{ notebook: Notebook; permission: string }>(`/collaboration/shared/${params.token}`)
      .then((res) => setData(res.data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load shared notebook'));
  }, [params.token]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <Card className="max-w-md p-8 text-center space-y-3">
          <h1 className="font-serif text-xl font-semibold">Shared Notebook Unavailable</h1>
          <p className="text-sm text-muted-foreground">{error}</p>
          <Link href="/login" className="inline-block text-sm font-medium text-primary hover:underline">
            Sign in to Notebook AI
          </Link>
        </Card>
      </div>
    );
  }

  if (!data) {
    return <div className="p-12 text-center text-sm text-muted-foreground">Loading shared notebook...</div>;
  }

  const { notebook, permission } = data;

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <BookOpen className="h-5 w-5 text-primary" />
            <div>
              <h1 className="font-serif text-2xl font-semibold">{notebook.title}</h1>
              <p className="text-xs text-muted-foreground">
                Shared by {notebook.owner?.name || notebook.owner?.email}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge>{permission}</Badge>
            <Link
              href={`/notebooks/${notebook.id}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Open in Editor
            </Link>
          </div>
        </div>

        <div className="space-y-6">
          {(notebook.pages ?? []).map((page) => (
            <Card key={page.id} className="relative overflow-hidden p-8 min-h-[380px]">
              <TemplatePatternSvg
                patternType="blank"
                paperBg={page.paperBackground}
                className="absolute inset-0 opacity-60"
              />
              <div className="relative z-10 space-y-3 text-slate-900">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <h2 className="font-serif text-lg font-semibold">{page.title}</h2>
                  <span className="text-xs text-slate-500">Page {page.pageNumber}</span>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed">
                  {page.plainText || 'Empty page'}
                </p>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
