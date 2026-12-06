'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Bell,
  Bot,
  Download,
  KeyRound,
  Palette,
  PenTool,
  Save,
  Shield,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { api, clearStoredTokens } from '@/services/api';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { fetchSession, setPreferences, setUser } from '@/store/authSlice';
import { setTheme } from '@/store/uiSlice';
import { formatBytes, resolveAssetUrl } from '@/lib/utils';
import { User, UserPreferences } from '@/types/inkfolio';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge, Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/modal';

function SettingsInner() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { user, preferences } = useAppSelector((s) => s.auth);

  const [name, setName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [phone, setPhone] = useState(user?.phone || '');

  const [themeVal, setThemeVal] = useState<'light' | 'dark' | 'system'>(
    preferences?.theme || 'system'
  );
  const [appearance, setAppearance] = useState(preferences?.workspaceAppearance || 'warm-paper');
  const [defaultPageSize, setDefaultPageSize] = useState(preferences?.defaultPageSize || 'A4');
  const [defaultPaperBg, setDefaultPaperBg] = useState(preferences?.defaultPaperBg || '#FAF8F4');
  const [language, setLanguage] = useState(preferences?.language || 'en');

  // Connected AI/Voice/Search Service keys (stored securely server-side, never returned raw)
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [fishAudioApiKey, setFishAudioApiKey] = useState('');
  const [tavilyApiKey, setTavilyApiKey] = useState('');

  // Security
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setUsername(user.username || '');
      setPhone(user.phone || '');
    }
    if (preferences) {
      setThemeVal(preferences.theme);
      setAppearance(preferences.workspaceAppearance);
      setDefaultPageSize(preferences.defaultPageSize);
      setDefaultPaperBg(preferences.defaultPaperBg);
      setLanguage(preferences.language);
    }
  }, [user, preferences]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.patch<User>('/auth/profile', {
        name: name.trim() || undefined,
        username: username.trim() || undefined,
        ...(phone.trim() ? { phone: phone.trim() } : {}),
      });
      dispatch(setUser(res.data));
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Profile update failed');
    } finally {
      setSaving(false);
    }
  };

  const uploadAvatar = async (file: File) => {
    const form = new FormData();
    form.append('avatar', file);
    try {
      const res = await api.patch<User>('/auth/profile-image', form);
      dispatch(setUser(res.data));
      toast.success('Profile avatar updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Avatar upload failed');
    }
  };

  const saveWorkspacePreferences = async () => {
    setSaving(true);
    try {
      const connectedServices: Record<string, string> = {};
      if (openaiApiKey.trim()) connectedServices.openaiApiKey = openaiApiKey.trim();
      if (geminiApiKey.trim()) connectedServices.geminiApiKey = geminiApiKey.trim();
      if (fishAudioApiKey.trim()) connectedServices.fishAudioApiKey = fishAudioApiKey.trim();
      if (tavilyApiKey.trim()) connectedServices.tavilyApiKey = tavilyApiKey.trim();

      const res = await api.patch<UserPreferences>('/preferences', {
        theme: themeVal,
        workspaceAppearance: appearance,
        defaultPageSize,
        defaultPaperBg,
        language,
        ...(Object.keys(connectedServices).length > 0 ? { connectedServices } : {}),
      });
      dispatch(setPreferences(res.data));
      dispatch(setTheme(themeVal));
      setOpenaiApiKey('');
      setGeminiApiKey('');
      setFishAudioApiKey('');
      setTavilyApiKey('');
      toast.success('Preferences & connected services saved');
      void dispatch(fetchSession());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save preferences');
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) return toast.error('Passwords do not match');
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword, confirmPassword });
      toast.success('Password changed. Please sign in again.');
      clearStoredTokens();
      router.replace('/login');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Password change failed');
    }
  };

  const exportAccountData = async () => {
    const res = await api.get<Record<string, unknown>>('/preferences/export-data');
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inkfolio-account-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Account data exported');
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h1 className="font-serif text-2xl font-semibold">Workspace & Account Settings</h1>
          <p className="text-sm text-muted-foreground">
            Manage profile, appearance, default notebook behavior, AI/STT keys, storage, and security.
          </p>
        </div>

        {/* 1. Profile & Account */}
        <Card className="p-6 space-y-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <UserIcon className="h-4 w-4 text-primary" /> Profile & Account
          </h2>
          <div className="flex flex-wrap items-center gap-4">
            {user?.avatar ? (
              <img
                src={resolveAssetUrl(user.avatar)}
                alt="Avatar"
                className="h-16 w-16 rounded-full object-cover border border-border"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 font-serif text-xl font-bold text-primary">
                {(user?.name || user?.email || 'I').slice(0, 1).toUpperCase()}
              </div>
            )}
            <label className="cursor-pointer rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-accent">
              Upload Photo
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void uploadAvatar(f);
                }}
              />
            </label>
          </div>

          <form onSubmit={(e) => void saveProfile(e)} className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Name</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Username</label>
              <Input value={username} onChange={(e) => setUsername(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Phone (E.164)</label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+15551234567" />
            </div>
            <div className="sm:col-span-3 flex justify-end">
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" /> Save Profile
              </Button>
            </div>
          </form>
        </Card>

        {/* 2. Appearance, Editor & Notebook Defaults */}
        <Card className="p-6 space-y-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <Palette className="h-4 w-4 text-primary" /> Appearance, Editor &amp; Notebook Defaults
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium">Theme Mode</label>
              <select
                value={themeVal}
                onChange={(e) => setThemeVal(e.target.value as typeof themeVal)}
                className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm"
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="system">System</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Workspace Palette</label>
              <select
                value={appearance}
                onChange={(e) => setAppearance(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm"
              >
                <option value="warm-paper">Warm Paper</option>
                <option value="crisp-studio">Crisp Studio</option>
                <option value="midnight-ink">Midnight Ink</option>
                <option value="sage-focus">Sage Focus</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Default Page Size</label>
              <select
                value={defaultPageSize}
                onChange={(e) => setDefaultPageSize(e.target.value as typeof defaultPageSize)}
                className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm"
              >
                <option value="A4">A4</option>
                <option value="LETTER">Letter</option>
                <option value="A5">A5</option>
                <option value="WIDESCREEN">Widescreen</option>
                <option value="INFINITE">Infinite</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm"
              >
                <option value="en">English</option>
                <option value="es">Español</option>
                <option value="fr">Français</option>
                <option value="de">Deutsch</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <PenTool className="h-4 w-4 text-muted-foreground" />
            <span>Default Paper Tint:</span>
            <input
              type="color"
              value={defaultPaperBg}
              onChange={(e) => setDefaultPaperBg(e.target.value)}
              className="h-7 w-10 cursor-pointer border-0 bg-transparent"
            />
          </div>
        </Card>

        {/* 3. Connected AI, Voice (Fish Audio) & Research Services */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold">
              <Bot className="h-4 w-4 text-primary" /> Connected AI, Fish Audio &amp; Search Services
            </h2>
            <Bell className="h-4 w-4 text-muted-foreground" />
          </div>
          <p className="text-xs text-muted-foreground">
            Optional API keys stored in your workspace preferences to power generative LLM chat,
            diagram OCR, Fish Audio transcription, and Tavily web research.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center justify-between text-xs font-medium">
                <span>OpenAI API Key</span>
                {preferences?.connectedServices?.hasOpenAiKey && (
                  <Badge variant="success">{preferences.connectedServices.openaiApiKeyMasked}</Badge>
                )}
              </label>
              <Input
                type="password"
                value={openaiApiKey}
                onChange={(e) => setOpenaiApiKey(e.target.value)}
                placeholder="sk-..."
              />
            </div>
            <div>
              <label className="mb-1 flex items-center justify-between text-xs font-medium">
                <span>Google Gemini API Key</span>
                {preferences?.connectedServices?.hasGeminiKey && (
                  <Badge variant="success">{preferences.connectedServices.geminiApiKeyMasked}</Badge>
                )}
              </label>
              <Input
                type="password"
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                placeholder="AIza..."
              />
            </div>
            <div>
              <label className="mb-1 flex items-center justify-between text-xs font-medium">
                <span>Fish Audio API Key (Speech-to-Text)</span>
                {preferences?.connectedServices?.hasFishAudioKey && (
                  <Badge variant="success">{preferences.connectedServices.fishAudioApiKeyMasked}</Badge>
                )}
              </label>
              <Input
                type="password"
                value={fishAudioApiKey}
                onChange={(e) => setFishAudioApiKey(e.target.value)}
                placeholder="Fish Audio bearer key"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center justify-between text-xs font-medium">
                <span>Tavily Search API Key</span>
                {preferences?.connectedServices?.hasTavilyKey && (
                  <Badge variant="success">{preferences.connectedServices.tavilyApiKeyMasked}</Badge>
                )}
              </label>
              <Input
                type="password"
                value={tavilyApiKey}
                onChange={(e) => setTavilyApiKey(e.target.value)}
                placeholder="tvly-..."
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button onClick={() => void saveWorkspacePreferences()} disabled={saving}>
              <Save className="h-4 w-4" /> Save Preferences &amp; Keys
            </Button>
          </div>
        </Card>

        {/* 4. Storage & Data Export */}
        <Card className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-semibold">Storage Usage &amp; Data Export</h2>
              <p className="text-xs text-muted-foreground">
                {preferences?.storage
                  ? `${formatBytes(preferences.storage.usedBytes)} used of ${formatBytes(
                      preferences.storage.quotaBytes
                    )} • ${preferences.storage.notebookCount} notebooks • ${
                      preferences.storage.documentCount
                    } documents`
                  : 'Checking storage usage...'}
              </p>
            </div>
            <Button variant="outline" onClick={() => void exportAccountData()}>
              <Download className="h-4 w-4" /> Export All Data (JSON)
            </Button>
          </div>
        </Card>

        {/* 5. Security, Password & Sessions */}
        <Card className="p-6 space-y-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <Shield className="h-4 w-4 text-primary" /> Security &amp; Active Sessions
          </h2>

          <form onSubmit={(e) => void changePassword(e)} className="grid gap-3 sm:grid-cols-3">
            <Input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              required
            />
            <Input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password"
              required
            />
            <div className="flex gap-2">
              <Input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm"
                required
              />
              <Button type="submit" variant="outline">
                <KeyRound className="h-4 w-4" />
              </Button>
            </div>
          </form>

          {preferences?.activeSessions && preferences.activeSessions.length > 0 && (
            <div className="space-y-2 border-t border-border pt-4">
              <p className="text-xs font-semibold text-muted-foreground">Active Sessions</p>
              {preferences.activeSessions.map((sess) => (
                <div
                  key={sess.id}
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                >
                  <span className="truncate">
                    {sess.userAgent || 'Browser session'} • {sess.ipAddress || 'localhost'}
                  </span>
                  <button
                    onClick={() =>
                      void api.delete(`/preferences/sessions/${sess.id}`).then(() => {
                        toast.success('Session revoked');
                        void dispatch(fetchSession());
                      })
                    }
                    className="text-destructive hover:underline"
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-border pt-4 flex items-center justify-between">
            <div className="text-xs">
              <p className="font-semibold text-destructive">Delete Account</p>
              <p className="text-muted-foreground">
                Permanently remove your profile, notebooks, and active sessions.
              </p>
            </div>
            <Button variant="destructive" size="sm" onClick={() => setDeleteConfirmOpen(true)}>
              <Trash2 className="h-4 w-4" /> Delete Account
            </Button>
          </div>
        </Card>
      </div>

      <ConfirmDialog
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        destructive
        title="Delete Account?"
        description="Enter your password below to permanently delete your Notebook AI account."
        confirmLabel="Delete Account"
        onConfirm={async () => {
          if (!deletePassword) {
            toast.error('Please enter your password in the prompt');
            return;
          }
          await api.delete('/auth/delete-account', { password: deletePassword });
          clearStoredTokens();
          router.replace('/login');
        }}
      />
      {deleteConfirmOpen && (
        <div className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2">
          <Input
            type="password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            placeholder="Confirm password to delete account"
            className="w-72 bg-card shadow-xl"
          />
        </div>
      )}
    </AppShell>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Loading settings...</div>}>
      <SettingsInner />
    </Suspense>
  );
}
