'use client';

import React, { useEffect } from 'react';
import { Provider } from 'react-redux';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { store, useAppDispatch, useAppSelector } from '@/store/store';
import { fetchSession } from '@/store/authSlice';
import { setTheme } from '@/store/uiSlice';

function ThemeAndSessionSync({ children }: { children: React.ReactNode }) {
  const dispatch = useAppDispatch();
  const { preferences } = useAppSelector((s) => s.auth);
  const { theme } = useAppSelector((s) => s.ui);

  useEffect(() => {
    void dispatch(fetchSession());
  }, [dispatch]);

  useEffect(() => {
    if (preferences?.theme) {
      dispatch(setTheme(preferences.theme));
    }
  }, [preferences?.theme, dispatch]);

  useEffect(() => {
    const root = document.documentElement;
    const isDark =
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark', isDark);
  }, [theme]);

  return <>{children}</>;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <Provider store={store}>
      <TooltipProvider delayDuration={250}>
        <ThemeAndSessionSync>
          {children}
          <Toaster richColors position="bottom-right" />
        </ThemeAndSessionSync>
      </TooltipProvider>
    </Provider>
  );
}
