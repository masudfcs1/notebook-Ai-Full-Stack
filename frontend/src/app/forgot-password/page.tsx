'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowRight, Mail } from 'lucide-react';
import { api } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post<{ developmentToken?: string }>('/auth/forgot-password', { email });
      setSent(true);
      setDevToken(res.data?.developmentToken || null);
      toast.success('Reset instructions sent');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md p-6 sm:p-8 space-y-5">
        <div>
          <h1 className="font-serif text-2xl font-semibold">Reset your password</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Enter your account email and we&apos;ll send a reset challenge.
          </p>
        </div>

        {sent ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              If an account matches <strong>{email}</strong>, a reset token has been generated.
            </p>
            {devToken && (
              <div className="rounded-xl border border-border bg-muted/50 p-3 text-xs">
                <p className="font-semibold">Development Reset Token:</p>
                <p className="mt-1 break-all font-mono text-[11px]">{devToken}</p>
              </div>
            )}
            <Button
              onClick={() =>
                router.push(devToken ? `/reset-password?token=${devToken}` : '/reset-password')
              }
              className="w-full"
            >
              Continue to Reset Password
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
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
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? 'Sending...' : 'Send Reset Token'}
            </Button>
          </form>
        )}

        <p className="text-center text-xs text-muted-foreground">
          <Link href="/login" className="text-primary hover:underline">
            Back to Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
