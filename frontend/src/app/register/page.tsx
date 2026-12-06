'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowRight, CheckCircle2, Lock, Mail, User as UserIcon } from 'lucide-react';
import { api } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { BrandLogo } from '@/components/shared/brand-logo';

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [registeredToken, setRegisteredToken] = useState<string | null>(null);
  const [registeredDone, setRegisteredDone] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post<{ developmentToken?: string }>('/auth/register', {
        name: name.trim(),
        ...(username.trim() ? { username: username.trim() } : {}),
        email: email.trim(),
        password,
        confirmPassword,
      });
      toast.success('Account created! Verify your email to activate.');
      setRegisteredToken(res.data?.developmentToken || null);
      setRegisteredDone(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  if (registeredDone) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <Card className="w-full max-w-md p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h2 className="font-serif text-2xl font-semibold">Verify your email</h2>
          <p className="text-sm text-muted-foreground">
            We sent a verification challenge for <strong>{email}</strong>.
          </p>
          {registeredToken && (
            <div className="rounded-xl border border-border bg-muted/50 p-3 text-left text-xs">
              <p className="font-semibold text-foreground">Development Verification Token:</p>
              <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">
                {registeredToken}
              </p>
            </div>
          )}
          <div className="flex flex-col gap-2 pt-2">
            <Button
              onClick={() =>
                router.push(
                  registeredToken ? `/verify-email?token=${registeredToken}` : '/verify-email'
                )
              }
            >
              Continue to Email Verification
              <ArrowRight className="h-4 w-4" />
            </Button>
            <Link href="/login" className="text-xs text-muted-foreground hover:underline">
              Back to Sign in
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md p-6 sm:p-8 shadow-lg">
        <div className="mb-6">
          <div className="mb-3">
            <BrandLogo size="md" />
          </div>
          <h1 className="font-serif text-2xl font-semibold">Create your workspace</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Start taking handwritten notes, analyzing PDFs, and researching with AI.
          </p>
        </div>

        <form onSubmit={(e) => void handleRegister(e)} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Full Name</label>
              <div className="relative">
                <UserIcon className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Mercer"
                  className="pl-9"
                  required
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Username</label>
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="alex_notes"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Email</label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@example.com"
                className="pl-9"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">
              Password (8+ chars, upper, lower, digit, symbol)
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Strong!Pass1"
                className="pl-9"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Confirm Password</label>
            <Input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat password"
              required
            />
          </div>

          <Button type="submit" disabled={loading} className="w-full h-10 mt-2">
            {loading ? 'Creating account...' : 'Create account'}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-muted-foreground">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
