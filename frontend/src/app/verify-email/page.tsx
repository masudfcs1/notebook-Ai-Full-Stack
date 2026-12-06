'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { api } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';

function VerifyEmailInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [token, setToken] = useState(params.get('token') || '');
  const [loading, setLoading] = useState(false);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    const t = params.get('token');
    if (t) setToken(t);
  }, [params]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;
    setLoading(true);
    try {
      await api.post('/auth/verify-email', { token: token.trim() });
      setVerified(true);
      toast.success('Email verified! You can now sign in.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md p-6 sm:p-8 space-y-5">
        {verified ? (
          <div className="text-center space-y-4">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
            <h1 className="font-serif text-2xl font-semibold">Email Verified</h1>
            <p className="text-sm text-muted-foreground">
              Your Notebook AI account is active and ready.
            </p>
            <Button onClick={() => router.push('/login')} className="w-full">
              Go to Sign In
            </Button>
          </div>
        ) : (
          <>
            <div>
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <KeyRound className="h-5 w-5" />
              </div>
              <h1 className="font-serif text-2xl font-semibold">Verify your email</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Paste the 64-character verification token sent to your email.
              </p>
            </div>
            <form onSubmit={(e) => void handleVerify(e)} className="space-y-4">
              <Input
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste verification token..."
                className="font-mono text-xs"
                required
              />
              <Button type="submit" disabled={loading} className="w-full">
                {loading ? 'Verifying...' : 'Verify Email'}
              </Button>
            </form>
            <p className="text-center text-xs text-muted-foreground">
              <Link href="/login" className="text-primary hover:underline">
                Back to Sign in
              </Link>
            </p>
          </>
        )}
      </Card>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Loading...</div>}>
      <VerifyEmailInner />
    </Suspense>
  );
}
