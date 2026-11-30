'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Toaster, toast as sonnerToast } from 'sonner';
import { readStoredCookieConsent } from '@/lib/cookie-consent';
import type { AuthUser, ChatMemberPresence, ChatMessage, DataPayload, Entry } from '@/lib/types';

type ToastKind = 'ok' | 'err' | 'info';
export type ToastAction = { label: string; onClick: () => void };

export type ChatSnapshot = {
  messages: ChatMessage[];
  presence: ChatMemberPresence[];
  unreadCount: number;
  lastReadId: number;
  muted: boolean;
  hasMore?: boolean;
  pinnedIds?: number[];
};

export type RegisterRequest = { date: string | null; entry: Entry | null };

type Ctx = {
  me: AuthUser;
  data: DataPayload | null;
  loading: boolean;
  error: string | null;
  isOffline: boolean;
  reload: () => Promise<void>;
  toast: (message: string, kind?: ToastKind, action?: ToastAction) => void;
  toasts: { id: number; message: string; kind: ToastKind }[];
  sound: boolean;
  haptics: boolean;
  setSound: (v: boolean) => void;
  setHaptics: (v: boolean) => void;
  reducedMotion: boolean;
  motionMode: 'studio' | 'quiet';
  setMotionMode: (v: 'studio' | 'quiet') => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  focusMode: boolean;
  setFocusMode: (v: boolean) => void;
  /** Shared "Registrera" dialog — opened from the topbar, overview, week strip or command palette. */
  register: RegisterRequest | null;
  openRegister: (req?: { date?: string; entry?: Entry | null }) => void;
  closeRegister: () => void;
  dailyFocusOpen: boolean;
  openDailyFocus: () => void;
  closeDailyFocus: () => void;
  paletteOpen: boolean;
  setPaletteOpen: (v: boolean) => void;
  askOpen: boolean;
  setAskOpen: (v: boolean) => void;
  helpOpen: boolean;
  setHelpOpen: (v: boolean) => void;
  unreadChatCount: number;
  setUnreadChatCount: (n: number) => void;
  chatSnapshot: ChatSnapshot | null;
  setChatSnapshot: React.Dispatch<React.SetStateAction<ChatSnapshot | null>>;
  chatStreamState: 'live' | 'reconnecting';
};

const AppContext = createContext<Ctx | null>(null);

export function AppProvider({ user, children }: { user: AuthUser; children: React.ReactNode }) {
  const [data, setData] = useState<DataPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; message: string; kind: ToastKind }[]>([]);
  const [sound, setSoundState] = useState(true);
  const [haptics, setHapticsState] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [motionMode, setMotionModeState] = useState<'studio' | 'quiet'>('studio');
  const [sidebarCollapsed, setSidebarCollapsedState] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [register, setRegister] = useState<RegisterRequest | null>(null);
  const [dailyFocusOpen, setDailyFocusOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [chatSnapshot, setChatSnapshot] = useState<ChatSnapshot | null>(null);
  const [chatStreamState, setChatStreamState] = useState<'live' | 'reconnecting'>('live');
  const lastNotifiedMsgId = useRef<number>(0);
  const idRef = useRef(0);
  const alive = useRef(true);

  const toast = useCallback((message: string, kind: ToastKind = 'ok', action?: ToastAction) => {
    const id = ++idRef.current;
    setToasts((list) => [...list.slice(-3), { id, message, kind }]);
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), kind === 'err' ? 5200 : 3400);

    const opts = {
      duration: kind === 'err' ? 5200 : action ? 5500 : 3400,
      action: action
        ? {
            label: action.label,
            onClick: action.onClick,
          }
        : undefined,
    };
    try {
      if (kind === 'err') sonnerToast.error(message, opts);
      else if (kind === 'info') sonnerToast.info(message, opts);
      else sonnerToast.success(message, opts);
    } catch {}
  }, []);

  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/data', { credentials: 'same-origin', cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `Serverfel (${res.status})`);
      if (!alive.current) return;
      setData(json);
      if (typeof json?.chatUnreadCount === 'number') setUnreadChatCount(json.chatUnreadCount);
      setError(null);
      setIsOffline(false);
    } catch (e: any) {
      if (alive.current) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) setIsOffline(true);
        setError(e?.message || 'Kunde inte hämta data.');
      }
    } finally {
      if (alive.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    if (typeof navigator !== 'undefined') setIsOffline(navigator.onLine === false);
    const onOffline = () => setIsOffline(true);
    const onOnline = () => {
      setIsOffline(false);
      void reload();
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    void reload();
    const timer = window.setInterval(() => void reload(), 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive.current = false;
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [reload]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
    let closed = false;
    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/chat/stream');
      es.onopen = () => {
        if (!closed) setChatStreamState('live');
      };
      es.onerror = () => {
        if (!closed) setChatStreamState('reconnecting');
      };
      es.addEventListener('snapshot', (ev) => {
        if (closed) return;
        try {
          const snap: ChatSnapshot = JSON.parse((ev as MessageEvent).data);
          setChatStreamState('live');
          setChatSnapshot(snap);
          if (typeof snap?.unreadCount === 'number') setUnreadChatCount(snap.unreadCount);
          const msgs = Array.isArray(snap?.messages) ? snap.messages : [];
          const newest = msgs[msgs.length - 1];
          if (newest && newest.id > lastNotifiedMsgId.current) {
            const firstRun = lastNotifiedMsgId.current === 0;
            lastNotifiedMsgId.current = newest.id;
            if (
              !firstRun &&
              !snap?.muted &&
              newest.sender_username !== user.username &&
              !newest.deleted_at &&
              window.location?.pathname !== '/team/chat'
            ) {
              toast(`Nytt meddelande från ${newest.sender_name}`, 'info');
            }
          }
        } catch {}
      });
    } catch {}
    return () => {
      closed = true;
      es?.close();
    };
  }, [user.username, toast]);

  useEffect(() => {
    const canPersistPrefs = () => {
      const c = readStoredCookieConsent();
      return c === null || c.preferences;
    };
    try {
      if (canPersistPrefs()) {
        setSoundState(localStorage.getItem('ll_sound') !== '0');
        setHapticsState(localStorage.getItem('ll_haptics') !== '0');
        setMotionModeState(localStorage.getItem('ll_motion') === 'quiet' ? 'quiet' : 'studio');
        setSidebarCollapsedState(localStorage.getItem('ll_sidebar_collapsed') === '1');
      }
    } catch {}
    const onConsentChange = () => {
      if (!canPersistPrefs()) {
        setSoundState(true);
        setHapticsState(true);
        setMotionModeState('studio');
        setSidebarCollapsedState(false);
      }
    };
    window.addEventListener('ll-cookie-consent-changed', onConsentChange);
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(!!mq?.matches);
    update();
    mq?.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('ll-cookie-consent-changed', onConsentChange);
      mq?.removeEventListener?.('change', update);
    };
  }, []);

  const setSound = useCallback((v: boolean) => {
    setSoundState(v);
    try {
      const c = readStoredCookieConsent();
      if (c === null || c.preferences) localStorage.setItem('ll_sound', v ? '1' : '0');
    } catch {}
  }, []);
  const setHaptics = useCallback((v: boolean) => {
    setHapticsState(v);
    try {
      const c = readStoredCookieConsent();
      if (c === null || c.preferences) localStorage.setItem('ll_haptics', v ? '1' : '0');
    } catch {}
  }, []);
  const setMotionMode = useCallback((v: 'studio' | 'quiet') => {
    setMotionModeState(v);
    try {
      const c = readStoredCookieConsent();
      if (c === null || c.preferences) localStorage.setItem('ll_motion', v);
    } catch {}
  }, []);
  const setSidebarCollapsed = useCallback((v: boolean) => {
    setSidebarCollapsedState(v);
    try {
      const c = readStoredCookieConsent();
      if (c === null || c.preferences) localStorage.setItem('ll_sidebar_collapsed', v ? '1' : '0');
    } catch {}
  }, []);

  const openRegister = useCallback((req?: { date?: string; entry?: Entry | null }) => {
    setRegister({ date: req?.date || null, entry: req?.entry || null });
  }, []);
  const closeRegister = useCallback(() => setRegister(null), []);
  const openDailyFocus = useCallback(() => setDailyFocusOpen(true), []);
  const closeDailyFocus = useCallback(() => setDailyFocusOpen(false), []);

  const value = useMemo<Ctx>(
    () => ({
      me: user,
      data,
      loading,
      error,
      isOffline,
      reload,
      toast,
      toasts,
      sound,
      haptics,
      setSound,
      setHaptics,
      reducedMotion,
      motionMode,
      setMotionMode,
      sidebarCollapsed,
      setSidebarCollapsed,
      focusMode,
      setFocusMode,
      register,
      openRegister,
      closeRegister,
      dailyFocusOpen,
      openDailyFocus,
      closeDailyFocus,
      paletteOpen,
      setPaletteOpen,
      askOpen,
      setAskOpen,
      helpOpen,
      setHelpOpen,
      unreadChatCount,
      setUnreadChatCount,
      chatSnapshot,
      setChatSnapshot,
      chatStreamState,
    }),
    [user, data, loading, error, isOffline, reload, toast, toasts, sound, haptics, setSound, setHaptics, reducedMotion, motionMode, setMotionMode, sidebarCollapsed, setSidebarCollapsed, focusMode, register, openRegister, closeRegister, dailyFocusOpen, openDailyFocus, closeDailyFocus, paletteOpen, askOpen, helpOpen, unreadChatCount, chatSnapshot, chatStreamState],
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <Toaster
        theme="dark"
        position="bottom-right"
        expand
        richColors={false}
        closeButton
        toastOptions={{
          className: 'll-sonner-toast',
          classNames: {
            toast: 'll-sonner-toast',
            title: 'll-sonner-title',
            actionButton: 'll-sonner-action',
            closeButton: 'll-sonner-close',
            success: 'll-sonner-ok',
            error: 'll-sonner-err',
            info: 'll-sonner-info',
          },
        }}
      />
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

export function useOptionalApp() {
  return useContext(AppContext);
}
