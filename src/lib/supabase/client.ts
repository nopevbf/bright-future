import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;

function readEnvVar(name: string): string {
  const importMetaEnv =
    typeof import.meta !== 'undefined' && (import.meta as any).env
      ? (import.meta as any).env[name]
      : undefined;
  const nodeEnv =
    typeof process !== 'undefined' && process.env ? process.env[name] : undefined;
  return String(importMetaEnv || nodeEnv || '').trim();
}

export function isSupabaseConfigured(): boolean {
  return Boolean(readEnvVar('VITE_SUPABASE_URL') && readEnvVar('VITE_SUPABASE_ANON_KEY'));
}

/**
 * Lazy singleton Supabase browser client.
 * Zero side-effects on module import so unit tests never hit live network.
 */
export function getSupabaseClient(): SupabaseClient {
  if (cachedClient) return cachedClient;

  const url = readEnvVar('VITE_SUPABASE_URL');
  const anonKey = readEnvVar('VITE_SUPABASE_ANON_KEY');

  if (!url || !anonKey) {
    throw new Error(
      'Supabase belum dikonfigurasi. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di environment.'
    );
  }

  cachedClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });

  return cachedClient;
}

/**
 * Shared selective-realtime table subscription helper.
 */
export function subscribeTableChanges<T>(
  tableName: string,
  fetcher: (client: SupabaseClient) => Promise<T[]>,
  onUpdate: (items: T[]) => void,
  onError?: (error: unknown) => void,
  client?: SupabaseClient
): () => void {
  if (!client && !isSupabaseConfigured()) return () => {};
  const supabase = client || getSupabaseClient();

  const refresh = async () => {
    try {
      const items = await fetcher(supabase);
      onUpdate(items);
    } catch (err) {
      if (onError) onError(err);
    }
  };

  void refresh();

  const channel = supabase
    .channel(`${tableName}_changes_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: tableName }, () => {
      void refresh();
    })
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
