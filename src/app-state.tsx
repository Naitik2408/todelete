import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as SQLite from 'expo-sqlite';
import { migrate, type Db } from './db/schema';
import { Repo } from './db/repo';
import { reconcile, type ReconcileResult } from './features/reminders/reconcile';
import { ensureChannel, expoAdapter } from './features/reminders/expoAdapter';
import { randomUUID } from 'expo-crypto';
import { setIdGenerator } from './db/repo';

setIdGenerator(randomUUID);

interface AppCtx {
  repo: Repo;
  version: number;
  /** Call after any mutation: refreshes screens and reconciles reminders. Resolves with the reconcile result. */
  changed: () => Promise<ReconcileResult | null>;
  weekStart: number;
  setWeekStart: (n: number) => Promise<void>;
  onboarded: boolean;
  setOnboarded: () => Promise<void>;
  lastReconcile: ReconcileResult | null;
}

const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside provider');
  return c;
}

type Boot = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; repo: Repo; weekStart: number; onboarded: boolean };

export function useBoot() {
  const [boot, setBoot] = useState<Boot>({ state: 'loading' });
  const start = useCallback(async () => {
    setBoot({ state: 'loading' });
    try {
      const db = await SQLite.openDatabaseAsync('daybyday.db');
      await migrate(db as unknown as Db);
      const repo = new Repo(db as unknown as Db);
      const [ws, ob] = await Promise.all([repo.getPref('week_start'), repo.getPref('onboarded')]);
      setBoot({ state: 'ready', repo, weekStart: ws === null ? 1 : Number(ws), onboarded: ob === '1' });
    } catch (e) {
      setBoot({ state: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(start);
  }, [start]);
  return { boot, retry: start };
}

export function AppProvider({ repo, initialWeekStart, initialOnboarded, children }: { repo: Repo; initialWeekStart: number; initialOnboarded: boolean; children: React.ReactNode }) {
  const [version, setVersion] = useState(0);
  const [weekStart, setWS] = useState(initialWeekStart);
  const [onboarded, setOb] = useState(initialOnboarded);
  const [lastReconcile, setLast] = useState<ReconcileResult | null>(null);
  const mounted = useRef(true);

  const runReconcile = useCallback(async () => {
    try {
      const r = await reconcile(repo, expoAdapter);
      if (mounted.current) setLast(r);
      return r;
    } catch {
      return null;
    }
  }, [repo]);

  const changed = useCallback(async () => {
    setVersion((v) => v + 1);
    const r = await runReconcile();
    setVersion((v) => v + 1); // reminder statuses may have changed
    return r;
  }, [runReconcile]);

  useEffect(() => {
    mounted.current = true;
    ensureChannel().catch(() => undefined);
    void Promise.resolve().then(changed);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') changed(); // refresh "today", roll habit reminder horizon, pick up permission changes
    });
    return () => {
      mounted.current = false;
      sub.remove();
    };
  }, [changed]);

  const value = useMemo<AppCtx>(
    () => ({
      repo,
      version,
      changed,
      weekStart,
      lastReconcile,
      onboarded,
      setWeekStart: async (n) => {
        await repo.setPref('week_start', String(n));
        setWS(n);
      },
      setOnboarded: async () => {
        await repo.setPref('onboarded', '1');
        setOb(true);
      },
    }),
    [repo, version, changed, weekStart, lastReconcile, onboarded],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Re-runs loader whenever data version changes. */
export function useData<T>(loader: (repo: Repo) => Promise<T>, deps: unknown[] = []): { data: T | null; error: string | null; reload: () => void } {
  const { repo, version } = useApp();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    loader(repo)
      .then((d) => {
        if (alive) {
          setData(d);
          setError(null);
        }
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, version, n, ...deps]);
  return { data, error, reload: () => setN((x) => x + 1) };
}
