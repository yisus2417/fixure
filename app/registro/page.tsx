'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSesion, registrar } from '@/lib/auth';
import { supabaseConfigurado } from '@/lib/supabase';
import AvisoConfig from '@/components/AvisoConfig';

export default function Registro() {
  const router = useRouter();
  const { usuario } = useSesion();
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (usuario) router.push('/dashboard');
  }, [usuario, router]);

  if (!supabaseConfigurado) return <AvisoConfig />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setAviso('');
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres');
      return;
    }
    setLoading(true);
    try {
      const { necesitaConfirmar } = await registrar(email.trim(), password, nombre.trim());
      if (necesitaConfirmar) {
        setAviso('✓ Cuenta creada. Te enviamos un correo: confírmalo y luego inicia sesión.');
        setLoading(false);
      } else {
        router.push('/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al registrar');
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h1 className="auth-title">Crea tu cuenta</h1>
        <p className="auth-subtitle">Empieza a crear fixtures en segundos</p>

        {error && <div className="alert alert-error">{error}</div>}
        {aviso && <div className="alert alert-success">{aviso}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="nombre">Tu nombre</label>
            <input type="text" id="nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Carlos Ramos" required />
          </div>

          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input type="email" id="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@email.com" autoComplete="email" required />
          </div>

          <div className="form-group">
            <label htmlFor="password">Contraseña</label>
            <input type="password" id="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 6 caracteres" autoComplete="new-password" minLength={6} required />
          </div>

          <button type="submit" className="btn btn-success w-full" disabled={loading} style={{ justifyContent: 'center' }}>
            {loading ? <span className="loading" /> : '⚡ Crear Cuenta'}
          </button>

          <p className="text-muted text-center" style={{ fontSize: '0.82rem', marginTop: '1rem' }}>
            🔒 Tus torneos se guardan en la nube. Solo tú puedes editarlos.
          </p>
        </form>

        <p className="auth-link">
          ¿Ya tienes cuenta? <Link href="/login">Inicia sesión</Link>
        </p>
      </div>
    </div>
  );
}
