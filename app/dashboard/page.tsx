'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Torneo } from '@/lib/types';
import { generarShareHash } from '@/lib/fixture';
import { useSesion, cerrarSesion } from '@/lib/auth';
import { listarTorneos, crearTorneoDB, eliminarTorneoDB } from '@/lib/db';
import { supabaseConfigurado } from '@/lib/supabase';
import AvisoConfig from '@/components/AvisoConfig';

function generarId(): string {
  return window.crypto.randomUUID();
}

/** Torneos que quedaron guardados en este navegador con la versión anterior (localStorage). */
function torneosLocales(): Torneo[] {
  const lista: Torneo[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith('futsal_torneos_')) {
      try {
        lista.push(...(JSON.parse(localStorage.getItem(k) || '[]') as Torneo[]));
      } catch { /* ignorar datos corruptos */ }
    }
  }
  return lista;
}

export default function Dashboard() {
  const router = useRouter();
  const { usuario, loading } = useSesion();
  const [torneos, setTorneos] = useState<Torneo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [locales, setLocales] = useState<Torneo[]>([]);

  const recargar = useCallback(async () => {
    try {
      setTorneos(await listarTorneos());
      setError('');
    } catch (e) {
      console.error(e);
      setError('No se pudieron cargar tus torneos. Revisa tu conexión o la configuración de Supabase.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!usuario) {
      router.push('/login');
      return;
    }
    recargar();
    setLocales(torneosLocales());
  }, [loading, usuario, router, recargar]);

  if (!supabaseConfigurado) return <AvisoConfig />;

  const crearTorneo = async (nombre: string, formato: 'liga' | 'eliminacion' | 'grupos', modalidad: string, numGrupos: number) => {
    if (!usuario) return;

    const nuevoTorneo: Torneo = {
      id: generarId(),
      nombre,
      formato,
      modalidad,
      numGrupos,
      creadorId: usuario.id,
      creadorNombre: usuario.nombre,
      equipos: [],
      partidos: [],
      estado: 'proximo',
      creadoEn: Date.now(),
      comparteHash: generarShareHash()
    };

    try {
      await crearTorneoDB(nuevoTorneo);
      setTorneos(prev => [...prev, nuevoTorneo]);
      setShowModal(false);
    } catch (e) {
      console.error(e);
      alert('No se pudo crear el torneo. Intenta de nuevo.');
    }
  };

  const eliminarTorneo = async (id: string) => {
    if (!confirm('¿Eliminar este torneo? Esta acción no se puede deshacer.')) return;
    try {
      await eliminarTorneoDB(id);
      setTorneos(prev => prev.filter(t => t.id !== id));
    } catch (e) {
      console.error(e);
      alert('No se pudo eliminar el torneo.');
    }
  };

  const importarLocales = async () => {
    if (!usuario) return;
    const existentes = new Set(torneos.map(t => t.comparteHash));
    let ok = 0;
    for (const t of locales) {
      if (existentes.has(t.comparteHash)) continue;
      // Nuevo id (el formato antiguo no siempre era UUID); se conserva el link público.
      const migrado: Torneo = { ...t, id: generarId(), creadorId: usuario.id, creadorNombre: usuario.nombre };
      try {
        await crearTorneoDB(migrado);
        ok++;
      } catch (e) {
        console.error('No se pudo importar', t.nombre, e);
      }
    }
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && (k.startsWith('futsal_torneos_') || k === 'futsal_usuarios' || k === 'futsal_current_user')) {
        localStorage.removeItem(k);
      }
    }
    setLocales([]);
    alert(`✓ ${ok} torneo(s) importados a tu cuenta`);
    recargar();
  };

  const logout = async () => {
    await cerrarSesion();
    router.push('/');
  };

  if (!usuario) return null;

  return (
    <div className="dashboard">
      <div className="dashboard-container">
        <div className="dashboard-header">
          <div>
            <h1 className="dashboard-title">Hola, {usuario.nombre} 👋</h1>
            <p className="text-muted">Gestiona tus fixtures de futsal</p>
          </div>
          <div className="flex gap-2 items-center">
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>
              ➕ Nuevo Fixture
            </button>
            <button onClick={logout} className="btn btn-secondary" style={{ color: 'var(--led-red)' }}>
              Salir
            </button>
          </div>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {locales.length > 0 && (
          <div className="alert alert-success" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <span>Encontramos {locales.length} torneo(s) guardados solo en este navegador. ¿Pasarlos a tu cuenta en la nube?</span>
            <button className="btn btn-primary btn-small" onClick={importarLocales}>☁️ Importar</button>
          </div>
        )}

        {cargando ? (
          <div className="empty-state"><span className="loading" /> Cargando...</div>
        ) : torneos.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">⚡</div>
            <h3>No tienes fixtures aún</h3>
            <p>Crea tu primer fixture de futsal</p>
            <button className="btn btn-primary mt-3" onClick={() => setShowModal(true)}>
              ➕ Crear Fixture
            </button>
          </div>
        ) : (
          <div className="torneos-grid">
            {torneos.map(torneo => (
              <div key={torneo.id} className="torneo-card">
                <h3>{torneo.nombre}</h3>
                <div className="card-info">
                  <span>📅 {torneo.formato}</span>
                  <span>⚽ {torneo.modalidad}</span>
                  <span>{torneo.equipos.length} equipos</span>
                </div>
                <div className="flex gap-1" style={{ marginBottom: '0.5rem' }}>
                  <span className="match-badge pendiente">{torneo.estado}</span>
                </div>
                <div className="flex gap-1" style={{ flexWrap: 'wrap' }}>
                  <Link href={`/torneo?id=${torneo.id}`} className="btn btn-primary btn-small" style={{ flex: 1, justifyContent: 'center' }}>
                    Gestionar
                  </Link>
                  <Link href={`/publico?h=${torneo.comparteHash}`} className="btn btn-secondary btn-small" target="_blank">
                    🔗 Ver
                  </Link>
                  <button onClick={() => eliminarTorneo(torneo.id)} className="btn btn-danger btn-small">
                    🗑️
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showModal && (
        <ModalCrearTorneo
          onClose={() => setShowModal(false)}
          onCreate={crearTorneo}
        />
      )}
    </div>
  );
}

function ModalCrearTorneo({ onClose, onCreate }: { onClose: () => void; onCreate: (nombre: string, formato: 'liga' | 'eliminacion' | 'grupos', modalidad: string, numGrupos: number) => void }) {
  const [nombre, setNombre] = useState('');
  const [formato, setFormato] = useState<'liga' | 'eliminacion' | 'grupos'>('liga');
  const [modalidad, setModalidad] = useState('futsal5');
  const [numGrupos, setNumGrupos] = useState(2);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    onCreate(nombre, formato, modalidad, numGrupos);
  };

  return (
    <div className="modal-overlay active" onClick={onClose}>
      <div className="modal-container" onClick={e => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>×</button>
        <h2 className="modal-title">⚡ Crear Nuevo Fixture</h2>
        <p className="modal-subtitle">Configura tu torneo de futsal</p>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Nombre del Fixture</label>
            <input
              type="text"
              value={nombre}
              onChange={e => setNombre(e.target.value)}
              placeholder="Ej: Copa Futsal 2024"
              required
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Formato</label>
              <select value={formato} onChange={e => setFormato(e.target.value as any)}>
                <option value="liga">Liga (todos contra todos)</option>
                <option value="eliminacion">Eliminación Directa</option>
                <option value="grupos">Fase de Grupos</option>
              </select>
            </div>

            <div className="form-group">
              <label>Modalidad</label>
              <select value={modalidad} onChange={e => setModalidad(e.target.value)}>
                <option value="futsal5">Futsal 5</option>
                <option value="futsal">Futsal (estándar)</option>
                <option value="futbol5">Fútbol 5</option>
                <option value="futbol7">Fútbol 7</option>
              </select>
            </div>
          </div>

          {formato === 'grupos' && (
            <div className="form-group">
              <label>Número de Grupos</label>
              <input
                type="number"
                value={numGrupos}
                onChange={e => setNumGrupos(parseInt(e.target.value))}
                min={2}
                max={8}
              />
            </div>
          )}

          <button type="submit" className="btn btn-primary w-full" style={{ justifyContent: 'center', marginTop: '1rem' }}>
            ⚡ Crear Fixture
          </button>
        </form>
      </div>
    </div>
  );
}
