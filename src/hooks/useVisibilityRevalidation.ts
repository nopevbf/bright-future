import { useEffect, useRef } from 'react';

const DEFAULT_THROTTLE_MS = 15_000;

/**
 * Rule 3: Coordinated Revalidation hook.
 * Refetches non-realtime relational tables when browser tab becomes visible or regains focus,
 * throttled to prevent redundant fetches.
 */
export function useVisibilityRevalidation(
  onRevalidate: () => void | Promise<void>,
  enabled = true,
  throttleMs = DEFAULT_THROTTLE_MS
): void {
  const lastRunRef = useRef<number>(0);
  const callbackRef = useRef(onRevalidate);
  callbackRef.current = onRevalidate;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const trigger = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastRunRef.current < throttleMs) return;
      lastRunRef.current = now;
      void callbackRef.current();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        trigger();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', trigger);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', trigger);
    };
  }, [enabled, throttleMs]);
}
