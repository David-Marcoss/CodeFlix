'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';

type FavoritesContextValue = {
  ids: Set<string>;
  pending: Set<string>;
  ready: boolean;
  toggle: (id: string) => Promise<void>;
};

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Entering an auth page unmounts the store, so another account cannot inherit its state.
  return pathname.startsWith('/auth/') ? (
    children
  ) : (
    <FavoritesStore>{children}</FavoritesStore>
  );
}

function FavoritesStore({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ids, setIds] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const idsRef = useRef(new Set<string>());
  const busy = useRef(new Set<string>());
  const mounted = useRef(false);
  const loadSequence = useRef(0);
  const revision = useRef(0);

  const load = useCallback(() => {
    const sequence = ++loadSequence.current;
    const currentRevision = revision.current;
    return fetch('/api/favorites', {
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    })
      .then(async (response) => {
        if (!mounted.current || sequence !== loadSequence.current) return;
        if ([401, 403].includes(response.status)) {
          router.replace('/auth/login');
          return;
        }
        if (!response.ok)
          throw new Error('Não foi possível carregar seus favoritos.');
        const output: { data: string[] } = await response.json();
        if (
          !mounted.current ||
          sequence !== loadSequence.current ||
          currentRevision !== revision.current ||
          busy.current.size > 0
        )
          return;
        idsRef.current = new Set(output.data);
        setIds(new Set(output.data));
        setLoadError('');
        setReady(true);
      })
      .catch(() => {
        if (
          mounted.current &&
          sequence === loadSequence.current &&
          currentRevision === revision.current &&
          busy.current.size === 0
        )
          setLoadError('Não foi possível carregar seus favoritos.');
      });
  }, [router]);

  useEffect(() => {
    mounted.current = true;
    void load();
    const onFocus = () => {
      void load();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      mounted.current = false;
      window.removeEventListener('focus', onFocus);
    };
  }, [load]);

  async function toggle(id: string) {
    if (!ready || busy.current.has(id)) return;
    busy.current.add(id);
    revision.current++;
    setPending(new Set(busy.current));
    const removing = idsRef.current.has(id);
    try {
      const response = await fetch(`/api/favorites/${id}`, {
        method: removing ? 'DELETE' : 'PUT',
        signal: AbortSignal.timeout(10000),
      });
      if (!mounted.current) return;
      if ([401, 403].includes(response.status)) {
        router.replace('/auth/login');
        return;
      }
      if (!response.ok) {
        const output = await response.json();
        throw new Error(
          output.message ||
            'Não foi possível atualizar os favoritos. Tente novamente.'
        );
      }
      if (!mounted.current) return;
      if (removing) idsRef.current.delete(id);
      else idsRef.current.add(id);
      setIds(new Set(idsRef.current));
    } catch (error) {
      throw new Error(
        error instanceof Error &&
          error.message &&
          !['TypeError', 'TimeoutError', 'SyntaxError', 'AbortError'].includes(
            error.name
          )
          ? error.message
          : 'Não foi possível atualizar os favoritos. Tente novamente.'
      );
    } finally {
      revision.current++;
      busy.current.delete(id);
      if (mounted.current) setPending(new Set(busy.current));
    }
  }

  return (
    <FavoritesContext.Provider value={{ ids, pending, ready, toggle }}>
      {children}
      {loadError && (
        <div
          role='alert'
          className='fixed right-4 bottom-4 left-4 z-[70] flex flex-wrap items-center justify-center gap-4 rounded-lg border border-red-600 bg-[#1d1d1d] p-4 text-sm text-white sm:left-auto'
        >
          <p>{loadError}</p>
          <button
            type='button'
            onClick={() => void load()}
            className='font-bold text-red-400 underline'
          >
            Tentar novamente
          </button>
        </div>
      )}
    </FavoritesContext.Provider>
  );
}

export function useFavorites() {
  const context = useContext(FavoritesContext);
  if (!context) throw new Error('Os favoritos precisam de FavoritesProvider.');
  return context;
}
