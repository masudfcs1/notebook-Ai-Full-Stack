'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowRight, BookOpen, Eye, EyeOff, Lock, Mail, Sparkles } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { loginDemoUser, loginUser } from '@/store/authSlice';
import { api } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { BrandLogo } from '@/components/shared/brand-logo';

export default function LoginPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { loading } = useAppSelector((s) => s.auth);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPass, setShowPass] = useState(false);
  const [unverifiedNotice, setUnverifiedNotice] = useState(false);
  const [devVerifyToken, setDevVerifyToken] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnverifiedNotice(false);
    const result = await dispatch(loginUser({ email, password, rememberMe }));
    if (loginUser.fulfilled.match(result)) {
      toast.success('Welcome back to Notebook AI');
      if (!result.payload.preferences?.onboardingCompleted) {
        router.replace('/onboarding');
      } else {
        router.replace('/');
      }
    } else {
      const msg = (result.payload as string) || 'Login failed';
      toast.error(msg);
      if (msg.toLowerCase().includes('verify your email')) {
        setUnverifiedNotice(true);
      }
    }
  };

  const handleDemoLogin = async () => {
    const result = await dispatch(loginDemoUser());
    if (loginDemoUser.fulfilled.match(result)) {
      toast.success('Signed in as Notebook AI Demo User');
      router.replace('/');
    } else {
      toast.error((result.payload as string) || 'Demo login failed');
    }
  };

  const handleResendVerification = async () => {
    try {
      const res = await api.post<{ developmentToken?: string }>('/auth/resend-verification', {
        email,
      });
      toast.success('Verification email sent');
      if (res.data?.developmentToken) {
        setDevVerifyToken(res.data.developmentToken);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not resend verification');
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2 bg-background">
      <div className="hidden flex-col justify-between bg-primary p-10 text-primary-foreground lg:flex">
        <BrandLogo size="lg" variant="light" />

        <div className="max-w-md space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium">
            <Sparkles className="h-3.5 w-3.5" />
            Handwriting + Structured Notes + AI Research
          </div>
          <h1 className="font-serif text-4xl font-semibold leading-tight">
            Where your handwriting, documents, and AI thinking converge.
          </h1>
          <p className="text-sm text-primary-foreground/80 leading-relaxed">
            Sketch naturally with a stylus, organize rich multi-page notebooks, annotate PDFs,
            synthesize live cited research, and automate recurring briefings.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-primary-foreground/70">
          <BookOpen className="h-4 w-4" />
          <span>Notebook AI Intelligent Workspace</span>
        </div>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10">
        <Card className="w-full max-w-md p-6 sm:p-8 shadow-lg">
          <div className="mb-6">
            <h2 className="font-serif text-2xl font-semibold">Sign in to Notebook AI</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Enter your workspace credentials to continue.
            </p>
          </div>

          <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="pl-9"
                  required
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-medium">Password</label>
                <Link href="/forgot-password" className="text-xs text-primary hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pl-9 pr-9"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded border-border"
              />
              Keep me signed in for 30 days
            </label>

            <Button type="submit" disabled={loading} className="w-full h-10">
              {loading ? 'Signing in...' : 'Sign in'}
              <ArrowRight className="h-4 w-4" />
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={() => void handleDemoLogin()}
              className="w-full h-10"
            >
              <Sparkles className="h-4 w-4 text-primary" />
              Continue as Demo User (1-Click)
            </Button>
          </form>

          {unverifiedNotice && (
            <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs space-y-2">
              <p className="font-medium text-amber-800 dark:text-amber-200">
                Your email is not verified yet.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => void handleResendVerification()}>
                  Resend Verification
                </Button>
                <Link
                  href={`/verify-email${devVerifyToken ? `?token=${devVerifyToken}` : ''}`}
                  className="inline-flex items-center rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                >
                  {devVerifyToken ? 'Verify Now (Dev Token Ready)' : 'Enter Verification Token'}
                </Link>
              </div>
            </div>
          )}

          <p className="mt-6 text-center text-xs text-muted-foreground">
            Don&apos;t have an account?{' '}
            <Link href="/register" className="font-semibold text-primary hover:underline">
              Create your Notebook AI workspace
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
