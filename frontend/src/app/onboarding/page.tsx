'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  FileUp,
  PenTool,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { api } from '@/services/api';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { setPreferences } from '@/store/authSlice';
import { setTheme } from '@/store/uiSlice';
import { Notebook, UserPreferences } from '@/types/inkfolio';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { BrandLogo } from '@/components/shared/brand-logo';
import { cn } from '@/lib/utils';

const USAGE_GOALS = [
  'Personal notes',
  'Academic study',
  'Professional work',
  'Research',
  'Journaling',
  'Creative planning',
];

const APPEARANCES = [
  { id: 'warm-paper', name: 'Warm Paper', bg: '#FAF8F4', theme: 'light' as const },
  { id: 'crisp-studio', name: 'Crisp Studio', bg: '#FFFFFF', theme: 'light' as const },
  { id: 'midnight-ink', name: 'Midnight Ink', bg: '#0F172A', theme: 'dark' as const },
  { id: 'sage-focus', name: 'Sage Focus', bg: '#F4F7F5', theme: 'light' as const },
];

export default function OnboardingPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { user, initialized } = useAppSelector((s) => s.auth);

  const [step, setStep] = useState(1);
  const [goals, setGoals] = useState<string[]>(['Personal notes']);
  const [appearance, setAppearance] = useState(APPEARANCES[0]);
  const [firstNotebookTitle, setFirstNotebookTitle] = useState('My First Notebook');
  const [firstTemplate, setFirstTemplate] = useState('cornell-notes');
  const [createdNotebookId, setCreatedNotebookId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  if (initialized && !user) {
    router.replace('/login');
    return null;
  }

  const toggleGoal = (goal: string) => {
    setGoals((prev) =>
      prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal]
    );
  };

  const handleUploadStarterDoc = async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    try {
      await api.post('/documents/upload', form);
      toast.success(`Imported "${file.name}" into your library`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Document import failed');
    }
  };

  const createStarterNotebook = async () => {
    if (!firstNotebookTitle.trim()) return;
    setSaving(true);
    try {
      const res = await api.post<Notebook>('/notebooks', {
        title: firstNotebookTitle.trim(),
        defaultTemplateId: firstTemplate,
        defaultPaperBg: appearance.bg === '#0F172A' ? '#FAF8F4' : appearance.bg,
      });
      setCreatedNotebookId(res.data.id);
      toast.success('First notebook created!');
      setStep(5);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create notebook');
    } finally {
      setSaving(false);
    }
  };

  const finishOnboarding = async (openEditor: boolean) => {
    setSaving(true);
    try {
      const res = await api.patch<UserPreferences>('/preferences', {
        onboardingCompleted: true,
        usageGoals: goals,
        workspaceAppearance: appearance.id,
        theme: appearance.theme,
        defaultTemplateId: firstTemplate,
      });
      dispatch(setPreferences(res.data));
      dispatch(setTheme(appearance.theme));
      toast.success('Welcome to Notebook AI!');
      if (openEditor && createdNotebookId) {
        router.replace(`/notebooks/${createdNotebookId}`);
      } else {
        router.replace('/');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save preferences');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6">
      <div className="mb-6 flex items-center gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <div
            key={n}
            className={cn(
              'h-2 rounded-full transition-all',
              n === step ? 'w-10 bg-primary' : n < step ? 'w-6 bg-primary/50' : 'w-6 bg-muted'
            )}
          />
        ))}
      </div>

      <Card className="w-full max-w-2xl p-6 sm:p-10 shadow-xl">
        {step === 1 && (
          <div className="space-y-6 text-center">
            <div className="flex justify-center">
              <BrandLogo size="lg" showText={false} />
            </div>
            <div className="space-y-2">
              <h1 className="font-serif text-3xl font-semibold">Welcome to Notebook AI</h1>
              <p className="mx-auto max-w-md text-sm text-muted-foreground">
                Your intelligent digital notebook uniting natural handwriting, structured notes,
                annotated PDFs, cited web research, and autonomous AI workflows.
              </p>
            </div>
            <Button size="lg" onClick={() => setStep(2)}>
              Get Started <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Step 2 of 5</p>
              <h2 className="mt-1 font-serif text-2xl font-semibold">
                What do you want to use Notebook AI for?
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Select all that apply so we can tailor templates and AI workflows.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {USAGE_GOALS.map((goal) => {
                const active = goals.includes(goal);
                return (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => toggleGoal(goal)}
                    className={cn(
                      'flex items-center justify-between rounded-xl border p-3.5 text-left text-sm font-medium transition-all',
                      active
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border hover:border-primary/40'
                    )}
                  >
                    <span>{goal}</span>
                    {active && <Check className="h-4 w-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
            <div className="flex justify-between pt-2">
              <Button variant="ghost" onClick={() => setStep(1)}>
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
              <Button onClick={() => setStep(3)}>
                Continue <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Step 3 of 5</p>
              <h2 className="mt-1 font-serif text-2xl font-semibold">
                Choose your workspace appearance
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                You can customize light, dark, and paper palettes anytime in Settings.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {APPEARANCES.map((item) => {
                const active = appearance.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setAppearance(item);
                      dispatch(setTheme(item.theme));
                    }}
                    className={cn(
                      'flex items-center gap-3 rounded-xl border p-4 text-left transition-all',
                      active ? 'border-primary ring-2 ring-primary/30' : 'border-border'
                    )}
                  >
                    <div
                      className="h-10 w-10 rounded-lg border border-border shadow-inner"
                      style={{ backgroundColor: item.bg }}
                    />
                    <div>
                      <div className="text-sm font-semibold">{item.name}</div>
                      <div className="text-xs text-muted-foreground capitalize">{item.theme} mode</div>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="flex justify-between pt-2">
              <Button variant="ghost" onClick={() => setStep(2)}>
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
              <Button onClick={() => setStep(4)}>
                Continue <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Step 4 of 5</p>
              <h2 className="mt-1 font-serif text-2xl font-semibold">
                Create your first notebook or import a document
              </h2>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium">Notebook Title</label>
                <Input
                  value={firstNotebookTitle}
                  onChange={(e) => setFirstNotebookTitle(e.target.value)}
                  placeholder="My Research & Study Notes"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium">Starter Template</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { slug: 'cornell-notes', name: 'Cornell Notes' },
                    { slug: 'dot-grid', name: 'Dot Grid' },
                    { slug: 'blank', name: 'Blank Canvas' },
                  ].map((t) => (
                    <button
                      key={t.slug}
                      type="button"
                      onClick={() => setFirstTemplate(t.slug)}
                      className={cn(
                        'rounded-lg border px-3 py-2 text-xs font-medium',
                        firstTemplate === t.slug
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border'
                      )}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-dashed border-border p-4">
                <label className="flex cursor-pointer items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <FileUp className="h-4 w-4 text-primary" />
                    Optional: Import a PDF or document right now
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.txt,.doc,.docx,image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadStarterDoc(f);
                    }}
                  />
                  <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-medium">
                    Choose File
                  </span>
                </label>
              </div>
            </div>
            <div className="flex justify-between pt-2">
              <Button variant="ghost" onClick={() => setStep(3)}>
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep(5)}>
                  Skip for now
                </Button>
                <Button disabled={saving} onClick={() => void createStarterNotebook()}>
                  {saving ? 'Creating...' : 'Create Notebook'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Step 5 of 5</p>
              <h2 className="mt-1 font-serif text-2xl font-semibold">
                Meet your AI Assistant & Studio Tools
              </h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border p-4 space-y-1.5">
                <PenTool className="h-5 w-5 text-primary" />
                <h3 className="text-sm font-semibold">Stylus & Ink</h3>
                <p className="text-xs text-muted-foreground">
                  Pen, highlighter, shapes, layers, and sticky notes with instant autosave.
                </p>
              </div>
              <div className="rounded-xl border border-border p-4 space-y-1.5">
                <Sparkles className="h-5 w-5 text-amber-500" />
                <h3 className="text-sm font-semibold">Contextual AI</h3>
                <p className="text-xs text-muted-foreground">
                  Explain selections, summarize PDFs, generate flashcards, and pin AI sticky notes.
                </p>
              </div>
              <div className="rounded-xl border border-border p-4 space-y-1.5">
                <Wand2 className="h-5 w-5 text-emerald-600" />
                <h3 className="text-sm font-semibold">Research & Crons</h3>
                <p className="text-xs text-muted-foreground">
                  Cited live web research and scheduled daily/weekly AI briefings.
                </p>
              </div>
            </div>

            <div className="flex justify-between pt-2">
              <Button variant="ghost" onClick={() => setStep(4)}>
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" disabled={saving} onClick={() => void finishOnboarding(false)}>
                  Go to Dashboard
                </Button>
                {createdNotebookId && (
                  <Button disabled={saving} onClick={() => void finishOnboarding(true)}>
                    <BookOpen className="h-4 w-4" /> Open My Notebook
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
