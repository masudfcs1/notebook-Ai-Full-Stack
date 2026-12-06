'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Bell,
  BookOpen,
  CalendarClock,
  CheckCheck,
  Clock,
  FileText,
  Globe,
  GraduationCap,
  Home,
  Layers,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Star,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { cn, formatRelativeDate, resolveAssetUrl } from '@/lib/utils';
import { api } from '@/services/api';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { loginDemoUser, logoutUser } from '@/store/authSlice';
import { setCommandPaletteOpen, setTheme, setUnreadNotifications } from '@/store/uiSlice';
import { AppNotification } from '@/types/inkfolio';
import { CommandPalette } from '@/components/shared/command-palette';
import { BrandLogo } from '@/components/shared/brand-logo';
import { Button } from '@/components/ui/button';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/select-and-overlay';

interface AppShellProps {
  children: React.ReactNode;
  onCreateNotebook?: () => void;
  allowGuest?: boolean;
}

export function AppShell({ children, onCreateNotebook, allowGuest = false }: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();

  const { user, preferences, initialized, loading } = useAppSelector((s) => s.auth);
  const { theme, unreadNotifications } = useAppSelector((s) => s.ui);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread' | 'collaboration' | 'automation'>('all');
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  useEffect(() => {
    if (!initialized) return;
    if (!user) {
      if (!allowGuest) {
        router.replace('/login');
      }
      return;
    }
    if (preferences && !preferences.onboardingCompleted && pathname !== '/onboarding') {
      router.replace('/onboarding');
    }
  }, [initialized, user, preferences, pathname, router, allowGuest]);

  useEffect(() => {
    if (!user) return;
    api
      .get<{ items: AppNotification[]; unreadCount: number }>('/notifications')
      .then((res) => {
        setNotifications(res.data.items);
        dispatch(setUnreadNotifications(res.data.unreadCount));
      })
      .catch(() => undefined);
  }, [user, dispatch, pathname]);

  if (!initialized || loading || (!user && !allowGuest)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Loading your Notebook AI workspace...</p>
        </div>
      </div>
    );
  }

  const currentView = searchParams.get('view') || '';
  const navItems = [
    { label: 'Home', href: '/', icon: Home, active: pathname === '/' },
    {
      label: 'My Notebooks',
      href: '/notebooks',
      icon: BookOpen,
      active: pathname === '/notebooks' && !currentView,
    },
    {
      label: 'Recent',
      href: '/notebooks?view=recent',
      icon: Clock,
      active: pathname === '/notebooks' && currentView === 'recent',
    },
    {
      label: 'Favorites',
      href: '/notebooks?view=favorites',
      icon: Star,
      active: pathname === '/notebooks' && currentView === 'favorites',
    },
    {
      label: 'Shared with Me',
      href: '/notebooks?view=shared',
      icon: Users,
      active: pathname === '/notebooks' && currentView === 'shared',
    },
    { label: 'AI Research', href: '/research', icon: Globe, active: pathname.startsWith('/research') },
    { label: 'Documents', href: '/documents', icon: FileText, active: pathname.startsWith('/documents') },
    {
      label: 'Tasks & Automation',
      href: '/automations',
      icon: CalendarClock,
      active: pathname.startsWith('/automations'),
    },
    { label: 'Study Studio', href: '/study', icon: GraduationCap, active: pathname.startsWith('/study') },
    { label: 'Templates', href: '/templates', icon: Layers, active: pathname.startsWith('/templates') },
    {
      label: 'Trash',
      href: '/notebooks?view=trashed',
      icon: Trash2,
      active: pathname === '/notebooks' && currentView === 'trashed',
    },
    { label: 'Settings', href: '/settings', icon: Settings, active: pathname.startsWith('/settings') },
  ];

  const markAllRead = async () => {
    await api.post('/notifications/read-all', {});
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    dispatch(setUnreadNotifications(0));
  };

  const markOneRead = async (n: AppNotification) => {
    if (!n.isRead) {
      await api.patch(`/notifications/${n.id}/read`, {});
      setNotifications((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item))
      );
      dispatch(setUnreadNotifications(Math.max(0, unreadNotifications - 1)));
    }
    setNotifOpen(false);
    if (n.link) {
      if (n.link.startsWith('/uploads/')) {
        window.open(resolveAssetUrl(n.link), '_blank');
      } else {
        router.push(n.link);
      }
    }
  };

  const toggleTheme = async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    dispatch(setTheme(next));
    try {
      await api.patch('/preferences', { theme: next });
    } catch {
      // Non-blocking preference save
    }
  };

  const handleLogout = async () => {
    await dispatch(logoutUser());
    router.replace('/login');
  };

  const handleDemoLogin = async () => {
    const res = await dispatch(loginDemoUser());
    if (loginDemoUser.fulfilled.match(res)) {
      router.push('/');
    }
  };

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between p-3">
      <div className="space-y-4">
        <div className="flex items-center justify-between px-2 py-1">
          <Link href="/" className="flex items-center">
            <BrandLogo size="md" />
          </Link>
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1 text-muted-foreground hover:bg-accent lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <Button
          onClick={() => {
            setMobileOpen(false);
            if (!user) {
              router.push('/login');
              return;
            }
            if (onCreateNotebook) onCreateNotebook();
            else router.push('/notebooks?create=1');
          }}
          className="w-full justify-start gap-2 rounded-xl shadow-sm"
        >
          <Plus className="h-4 w-4" />
          New Notebook
        </Button>

        <nav className="space-y-0.5">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                item.active
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              )}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          ))}
        </nav>
      </div>

      <div className="border-t border-border pt-3">
        {user ? (
          <div className="flex items-center gap-2.5 rounded-xl px-2 py-2">
            <Avatar>
              <AvatarImage src={resolveAssetUrl(user.avatar)} alt={user.name || user.email} />
              <AvatarFallback>
                {(user.name || user.email).slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold">{user.name || user.username}</p>
              <p className="truncate text-[11px] text-muted-foreground">{user.email}</p>
            </div>
            <button
              onClick={() => void handleLogout()}
              title="Log out"
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="space-y-2 px-1 py-1">
            <p className="text-[11px] font-medium text-muted-foreground">Browsing as Guest</p>
            <Button
              size="sm"
              className="w-full text-xs"
              onClick={() => void handleDemoLogin()}
            >
              Try Demo Workspace
            </Button>
            <div className="flex gap-1.5">
              <Link
                href="/login"
                className="flex-1 rounded-lg border border-border px-2.5 py-1.5 text-center text-xs font-medium hover:bg-accent"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="flex-1 rounded-lg bg-secondary px-2.5 py-1.5 text-center text-xs font-medium hover:bg-accent"
              >
                Sign up
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <CommandPalette />

      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border bg-card/70 backdrop-blur-sm lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">{SidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-50 w-72 bg-card border-r border-border">{SidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-md lg:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-muted-foreground hover:bg-accent lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              onClick={() => dispatch(setCommandPaletteOpen(true))}
              className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-1.5 text-sm text-muted-foreground shadow-xs hover:border-primary/40 hover:text-foreground w-56 sm:w-80"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="truncate">Search notes, PDFs, research...</span>
              <kbd className="ml-auto hidden rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono sm:inline">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void toggleTheme()}
              title="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            {!user && (
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => void handleDemoLogin()}>
                  Live Demo
                </Button>
                <Link href="/login">
                  <Button variant="outline" size="sm">
                    Sign in
                  </Button>
                </Link>
                <Link href="/register">
                  <Button size="sm">Get Started</Button>
                </Link>
              </div>
            )}

            {user && (
              <Popover open={notifOpen} onOpenChange={setNotifOpen}>
                <PopoverTrigger asChild>
                  <Button variant="ghost" size="icon" title="Notifications" className="relative">
                    <Bell className="h-4 w-4" />
                    {unreadNotifications > 0 && (
                      <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                        {unreadNotifications > 9 ? '9+' : unreadNotifications}
                      </span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-80 sm:w-96">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-semibold">Activity & Notifications</span>
                    <button
                      onClick={() => void markAllRead()}
                      className="flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                    </button>
                  </div>
                  <div className="mb-2 flex gap-1">
                    {(['all', 'unread', 'collaboration', 'automation'] as const).map((f) => (
                      <button
                        key={f}
                        onClick={() => setNotifFilter(f)}
                        className={cn(
                          'rounded-md px-2 py-0.5 text-[11px] capitalize',
                          notifFilter === f ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                        )}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                  <div className="max-h-80 space-y-1.5 overflow-y-auto">
                    {notifications.filter((n) =>
                      notifFilter === 'unread'
                        ? !n.isRead
                        : notifFilter === 'collaboration'
                          ? n.type.startsWith('collaboration')
                          : notifFilter === 'automation'
                            ? n.type.startsWith('automation') || n.type.startsWith('research')
                            : true
                    ).length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        No notifications match this filter.
                      </p>
                    ) : (
                      notifications
                        .filter((n) =>
                          notifFilter === 'unread'
                            ? !n.isRead
                            : notifFilter === 'collaboration'
                              ? n.type.startsWith('collaboration')
                              : notifFilter === 'automation'
                                ? n.type.startsWith('automation') || n.type.startsWith('research')
                                : true
                        )
                        .map((n) => (
                        <button
                          key={n.id}
                          onClick={() => void markOneRead(n)}
                          className={cn(
                            'w-full rounded-xl p-2.5 text-left transition-colors hover:bg-accent',
                            !n.isRead && 'bg-primary/5 border border-primary/15'
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold">{n.title}</span>
                            <span className="shrink-0 text-[10px] text-muted-foreground">
                              {formatRelativeDate(n.createdAt)}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                            {n.message}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
