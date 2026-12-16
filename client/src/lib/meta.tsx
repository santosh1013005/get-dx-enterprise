import { createContext, useContext, type ReactNode } from 'react';
import { useApi, type Meta } from './api';

const MetaContext = createContext<{ meta: Meta | null; error: string | null }>({ meta: null, error: null });

export function MetaProvider({ children }: { children: ReactNode }) {
  const { data, error } = useApi<Meta>('/meta');
  return <MetaContext.Provider value={{ meta: data, error }}>{children}</MetaContext.Provider>;
}

export const useMeta = () => useContext(MetaContext);
