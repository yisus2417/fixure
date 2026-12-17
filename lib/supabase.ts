import { createClient, SupabaseClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseConfigurado = Boolean(url && anonKey);

let cliente: SupabaseClient | null = null;

/** Cliente único de Supabase (solo navegador). La anon key es pública: la seguridad la da RLS. */
export function supabase(): SupabaseClient {
  if (!supabaseConfigurado) {
    throw new Error(
      'Supabase no está configurado. Define NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY (ver README).'
    );
  }
  if (!cliente) {
    cliente = createClient(url!, anonKey!, {
      auth: { persistSession: true, autoRefreshToken: true },
    });
  }
  return cliente;
}
