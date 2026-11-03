import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react';

/**
 * Minimal hash router. Hash URLs keep static hosting (Netlify) trivial
 * and need no rewrite rules. Routes: #/overview, #/stations/SRC-MN-001, …
 */
function subscribe(fn: () => void) {
  window.addEventListener('hashchange', fn);
  return () => window.removeEventListener('hashchange', fn);
}
/** Standalone field app build (field.html) sets window.SRC_APP = 'field'. */
export const IS_FIELD_APP = typeof window !== 'undefined' && (window as unknown as { SRC_APP?: string }).SRC_APP === 'field';
const getHash = () => window.location.hash.replace(/^#/, '') || (IS_FIELD_APP ? '/field' : '/overview');

export function useRoute() {
  const path = useSyncExternalStore(subscribe, getHash);
  const [pathname, query = ''] = path.split('?');
  const segments = pathname.split('/').filter(Boolean);
  return { path: pathname, segments, params: new URLSearchParams(query) };
}

export function navigate(to: string) {
  window.location.hash = to;
}

export function Link({ to, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  return (
    <a
      href={`#${to}`}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
      }}
      {...rest}
    />
  );
}
