'use client';

import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { Torneo } from './types';

const TABLA = 'torneos';

export async function listarTorneos(): Promise<Torneo[]> {
  const { data, error } = await supabase()
    .from(TABLA)
    .select('data')
    .order('creado_en', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((r) => r.data as Torneo);
}

export async function obtenerTorneo(id: string): Promise<Torneo | null> {
  const { data, error } = await supabase().from(TABLA).select('data').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? (data.data as Torneo) : null;
}

export async function crearTorneoDB(torneo: Torneo): Promise<void> {
  const { error } = await supabase().from(TABLA).insert({
    id: torneo.id,
    comparte_hash: torneo.comparteHash,
    nombre: torneo.nombre,
    data: torneo,
  });
  if (error) throw error;
}

export async function guardarTorneoDB(torneo: Torneo): Promise<void> {
  const { error } = await supabase()
    .from(TABLA)
    .update({ nombre: torneo.nombre, data: torneo })
    .eq('id', torneo.id);
  if (error) throw error;
}

export async function eliminarTorneoDB(id: string): Promise<void> {
  const { error } = await supabase().from(TABLA).delete().eq('id', id);
  if (error) throw error;
}

/** Lectura pública (sin login) por hash, vía función SQL segura. */
export async function obtenerTorneoPublico(hash: string): Promise<Torneo | null> {
  const { data, error } = await supabase().rpc('obtener_torneo_publico', { p_hash: hash });
  if (error) throw error;
  return (data as Torneo) ?? null;
}

// ---------- Tiempo real ----------
// El organizador emite un "aviso" (sin datos) por un canal broadcast cada vez que guarda;
// la vista pública, al recibirlo, vuelve a leer el torneo desde la base de datos.
// Así nadie puede inyectar datos falsos aunque conozca el canal.

const nombreCanal = (hash: string) => `torneo-${hash}`;

export function abrirCanalEmisor(hash: string): { avisar: () => void; cerrar: () => void } {
  const canal: RealtimeChannel = supabase().channel(nombreCanal(hash));
  canal.subscribe();
  return {
    avisar: () => {
      canal.send({ type: 'broadcast', event: 'cambio', payload: { t: Date.now() } });
    },
    cerrar: () => {
      supabase().removeChannel(canal);
    },
  };
}

export function escucharCambios(hash: string, alCambiar: () => void): () => void {
  const canal = supabase()
    .channel(nombreCanal(hash))
    .on('broadcast', { event: 'cambio' }, () => alCambiar())
    .subscribe();
  return () => {
    supabase().removeChannel(canal);
  };
}
