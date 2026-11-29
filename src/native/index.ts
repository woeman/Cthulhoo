// The game inside its phone app (the Capacitor shell under android/ and ios/).
// This file is all the website ever loads of it: whether we are in the app, and
// the website's own address. What talks to the phone itself (./bridge) is
// fetched only inside the app.

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
}
const cap = (globalThis as { Capacitor?: CapacitorGlobal }).Capacitor;

/** True inside the phone app, false on the website and in tests. */
export const NATIVE: boolean = !!cap?.isNativePlatform?.();

/** 'ios' or 'android' inside the app, 'web' elsewhere. */
export const PLATFORM: string = NATIVE ? (cap?.getPlatform?.() ?? 'web') : 'web';

/** Where the game lives on the web: what a shared link must point to, since the app's own address means nothing to anyone else. */
export const SITE_URL: string = String(import.meta.env.VITE_SITE_URL || 'https://woeman.github.io/Cthulhoo/').replace(/\/*$/, '/');

/** The page's address as others can reach it. */
export const siteHref = (): string => (NATIVE ? SITE_URL : location.href);

/** The part that talks to the phone. Only ever asked for inside the app. */
export const bridge = () => import('./bridge');

/**
 * Inside the app, tries each base in turn: the website first (so answer lists
 * and class packs are as fresh as the site's, between app updates), then the
 * copy that shipped inside the app. With no line, straight to the copy.
 */
export function freshFirst<A extends unknown[], T>(remote: (...a: A) => Promise<T>, local: (...a: A) => Promise<T>): (...a: A) => Promise<T> {
  return async (...a) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return local(...a);
    try {
      return await remote(...a);
    } catch {
      return local(...a);
    }
  };
}
