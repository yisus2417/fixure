'use client';

import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase, supabaseConfigurado } from './supabase';
import { Usuario } from './types';

export function aUsuario(user: User): Usuario {
  return {
    id: user.id,
    email: user.email ?? '',
    nombre: (user.user_metadata?.nombre as string) || (user.email ?? '').split('@')[0],
    createdAt: new Date(user.created_at).getTime(),
  };
}

/** Sesión actual del organizador. `loading` es true hasta saber si hay sesión. */
export function useSesion() {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabaseConfigurado) {
      setLoading(false);
      return;
    }
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => {
      setUsuario(data.session ? aUsuario(data.session.user) : null);
      setLoading(false);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_evento, session) => {
      setUsuario(session ? aUsuario(session.user) : null);
      setLoading(false);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return { usuario, loading };
}

export async function registrar(email: string, password: string, nombre: string) {
  const { data, error } = await supabase().auth.signUp({
    email,
    password,
    options: {
      data: { nombre },
      emailRedirectTo: typeof window !== 'undefined' ? `${window.location.origin}/dashboard` : undefined,
    },
  });
  if (error) throw new Error(traducirError(error.message));
  // Con confirmación activa, Supabase no da error si el email ya existe: devuelve un usuario sin identidades.
  if (data.user && data.user.identities && data.user.identities.length === 0) {
    throw new Error('Este email ya está registrado. Inicia sesión.');
  }
  // Si "Confirm email" está activo en Supabase, no hay sesión hasta confirmar el correo.
  return { necesitaConfirmar: !data.session };
}

export async function iniciarSesion(email: string, password: string) {
  const { error } = await supabase().auth.signInWithPassword({ email, password });
  if (error) throw new Error(traducirError(error.message));
}

export async function cerrarSesion() {
  await supabase().auth.signOut();
}

function traducirError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Email o contraseña incorrectos';
  if (m.includes('email not confirmed'))
    return 'Esta cuenta aún no está confirmada. Revisa tu correo o pide al administrador que la confirme en Supabase.';
  if (m.includes('already registered')) return 'Este email ya está registrado';
  if (m.includes('password should be at least')) return 'La contraseña debe tener al menos 6 caracteres';
  if (m.includes('rate limit')) return 'Demasiados intentos, espera unos minutos';
  return msg;
}
