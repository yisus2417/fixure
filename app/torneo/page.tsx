'use client';

import { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Torneo, Equipo, Partido } from '@/lib/types';
import { generarLigaRoundRobin, generarEliminacion, generarGrupos, ordenarEquipos, avanzarGanador, iniciarPartido, terminarPartido, actualizarMarcador, pasarEntreTiempo, iniciarSegundoTiempo } from '@/lib/fixture';
import { useSesion } from '@/lib/auth';
import { obtenerTorneo, guardarTorneoDB, abrirCanalEmisor } from '@/lib/db';
import { supabaseConfigurado } from '@/lib/supabase';
import LlaveEliminacion from '@/components/LlaveEliminacion';
import AvisoConfig from '@/components/AvisoConfig';

function generarId(): string {
  return window.crypto.randomUUID();
}

/** Cada cuánto se sube a la nube un cambio que es SOLO el cronómetro (ms). */
const INTERVALO_RELOJ_MS = 5000;

type EstadoSync = 'ok' | 'guardando' | 'error';

export default function PaginaTorneo() {
  return (
    <Suspense fallback={null}>
      <TorneoDesdeUrl />
    </Suspense>
  );
}

function TorneoDesdeUrl() {
  const id = useSearchParams().get('id') ?? '';
  return <GestionarTorneo key={id} id={id} />;
}

function GestionarTorneo({ id }: { id: string }) {
  const router = useRouter();
  const { usuario, loading } = useSesion();
  const [torneo, setTorneo] = useState<Torneo | null>(null);
  const [tab, setTab] = useState<'equipos' | 'partidos' | 'tabla'>('equipos');
  const [showModalEquipo, setShowModalEquipo] = useState(false);
  const [baseUrl, setBaseUrl] = useState('');
  const [estadoSync, setEstadoSync] = useState<EstadoSync>('ok');

  // --- cola de guardado: siempre se sube la última versión, en orden ---
  const ultimoRef = useRef<Torneo | null>(null);
  const sucioRef = useRef(false);
  const escribiendoRef = useRef(false);
  const ultimaEscrituraRef = useRef(0);
  const canalRef = useRef<{ avisar: () => void; cerrar: () => void } | null>(null);

  useEffect(() => {
    // Dominio público fijo (p. ej. https://fixure1.vercel.app) para que el link compartido
    // nunca sea una URL de previsualización, que puede pedir iniciar sesión.
    const publico = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '');
    setBaseUrl(publico || window.location.origin);
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!usuario) {
      router.push('/login');
      return;
    }
    obtenerTorneo(id)
      .then(encontrado => {
        if (!encontrado) {
          alert('Torneo no encontrado');
          router.push('/dashboard');
          return;
        }
        ultimoRef.current = encontrado;
        setTorneo(encontrado);
      })
      .catch(e => {
        console.error(e);
        alert('No se pudo cargar el torneo');
        router.push('/dashboard');
      });
  }, [id, loading, usuario, router]);

  const hash = torneo?.comparteHash;
  useEffect(() => {
    if (!hash) return;
    canalRef.current = abrirCanalEmisor(hash);
    return () => {
      canalRef.current?.cerrar();
      canalRef.current = null;
    };
  }, [hash]);

  const subir = useCallback(async () => {
    if (escribiendoRef.current) return;
    escribiendoRef.current = true;
    while (sucioRef.current && ultimoRef.current) {
      sucioRef.current = false;
      setEstadoSync('guardando');
      try {
        await guardarTorneoDB(ultimoRef.current);
        ultimaEscrituraRef.current = Date.now();
        canalRef.current?.avisar();
        setEstadoSync('ok');
      } catch (e) {
        console.error('Error guardando en Supabase:', e);
        sucioRef.current = true; // se reintenta con el próximo cambio
        setEstadoSync('error');
        break;
      }
    }
    escribiendoRef.current = false;
  }, []);

  /** Actualiza la pantalla al instante y sube a la nube. */
  const guardar = useCallback((actualizado: Torneo, soloReloj = false) => {
    ultimoRef.current = actualizado;
    sucioRef.current = true;
    setTorneo({ ...actualizado });
    if (!soloReloj || Date.now() - ultimaEscrituraRef.current >= INTERVALO_RELOJ_MS) {
      subir();
    }
  }, [subir]);

  // Avisar si se intenta cerrar la pestaña con cambios sin subir
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (sucioRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []);

  // Cronómetro de partidos en vivo
  useEffect(() => {
    if (!torneo) return;
    const interval = setInterval(() => {
      const actual = ultimoRef.current;
      if (!actual) return;
      if (!actual.partidos.some(p => p.estado === 'en_vivo' && p.tiempo !== 'entre_tiempo')) return;

      const nuevosPartidos = actual.partidos.map(p => {
        if (p.estado === 'en_vivo' && p.tiempo !== 'entre_tiempo') {
          let nuevoMinuto = p.minutoActual || 0;
          let nuevoSegundo = (p.segundoActual || 0) + 1;
          if (nuevoSegundo >= 60) {
            nuevoSegundo = 0;
            nuevoMinuto++;
          }
          return { ...p, minutoActual: nuevoMinuto, segundoActual: nuevoSegundo };
        }
        return p;
      });
      guardar({ ...actual, partidos: nuevosPartidos }, true);
    }, 1000);

    return () => clearInterval(interval);
  }, [torneo !== null, guardar]); // eslint-disable-line react-hooks/exhaustive-deps

  const agregarEquipo = (nombre: string, color: string) => {
    if (!torneo) return;
    const nuevo: Equipo = {
      id: generarId(),
      nombre,
      color,
      estadisticas: { jugados: 0, ganados: 0, empatados: 0, perdidos: 0, golesFavor: 0, golesContra: 0, puntos: 0 }
    };
    guardar({ ...torneo, equipos: [...torneo.equipos, nuevo] });
    setShowModalEquipo(false);
  };

  const eliminarEquipo = (eqId: string) => {
    if (!torneo) return;
    if (!confirm('¿Eliminar equipo?')) return;
    guardar({
      ...torneo,
      equipos: torneo.equipos.filter(e => e.id !== eqId),
      partidos: torneo.partidos.filter(p => p.local !== eqId && p.visitante !== eqId)
    });
  };

  const generarFixture = () => {
    if (!torneo || torneo.equipos.length < 2) {
      alert('Necesitas al menos 2 equipos');
      return;
    }

    let partidos: Partido[] = [];
    if (torneo.formato === 'liga') {
      partidos = generarLigaRoundRobin(torneo.equipos);
    } else if (torneo.formato === 'eliminacion') {
      partidos = generarEliminacion(torneo.equipos);
    } else {
      partidos = generarGrupos(torneo.equipos, torneo.numGrupos || 2);
    }

    guardar({ ...torneo, partidos, estado: 'activo' });
    alert(`✓ ${partidos.length} partidos generados`);
  };

  const registrarResultado = (partidoId: string, golesLocal: number, golesVisitante: number) => {
    if (!torneo) return;
    const partido = torneo.partidos.find(p => p.id === partidoId);
    if (!partido) return;

    let partidosActualizados = actualizarMarcador(torneo.partidos, partidoId, golesLocal, golesVisitante);
    const actualizado = { ...torneo, partidos: partidosActualizados };
    guardar(actualizado);
  };

  const iniciarPartidoUI = (partidoId: string) => {
    if (!torneo) return;
    const partido = torneo.partidos.find(p => p.id === partidoId);
    if (!partido || partido.estado !== 'pendiente') return;
    const actualizado = { ...torneo, partidos: iniciarPartido(torneo.partidos, partidoId) };
    guardar(actualizado);
  };

  const pasarEntreTiempoUI = (partidoId: string) => {
    if (!torneo) return;
    const partido = torneo.partidos.find(p => p.id === partidoId);
    if (!partido || partido.estado !== 'en_vivo' || partido.tiempo !== 'primer_tiempo') return;
    const actualizado = { ...torneo, partidos: pasarEntreTiempo(torneo.partidos, partidoId) };
    guardar(actualizado);
  };

  const iniciarSegundoTiempoUI = (partidoId: string) => {
    if (!torneo) return;
    const partido = torneo.partidos.find(p => p.id === partidoId);
    if (!partido || partido.estado !== 'en_vivo' || partido.tiempo !== 'entre_tiempo') return;
    const actualizado = { ...torneo, partidos: iniciarSegundoTiempo(torneo.partidos, partidoId) };
    guardar(actualizado);
  };

  const terminarPartidoUI = (partidoId: string) => {
    if (!torneo) return;
    const partido = torneo.partidos.find(p => p.id === partidoId);
    if (!partido || partido.estado !== 'en_vivo') return;
    const actualizado = { ...torneo, partidos: terminarPartido(torneo.partidos, partidoId) };
    if (torneo.formato === 'eliminacion') {
      const conGanador = avanzarGanador(actualizado.partidos, partidoId);
      guardar({ ...actualizado, partidos: conGanador });
    } else {
      guardar(actualizado);
    }
  };

  const copiarLink = () => {
    if (!torneo || !baseUrl) return;
    const link = `${baseUrl}/publico?h=${torneo.comparteHash}`;
    navigator.clipboard.writeText(link);
    alert('✓ Link copiado');
  };

  if (!supabaseConfigurado) return <AvisoConfig />;
  if (!torneo) return <div className="dashboard"><div className="dashboard-container"><span className="loading" /> Cargando...</div></div>;

  const equiposOrdenados = ordenarEquipos(torneo.equipos);

  return (
    <div className="dashboard">
      <div className="dashboard-container">
        <div className="dashboard-header">
          <div>
            <h1 className="dashboard-title">{torneo.nombre}</h1>
            <p className="text-muted">
              {torneo.formato} · {torneo.modalidad} · {torneo.equipos.length} equipos ·{' '}
              <span style={{ color: estadoSync === 'error' ? 'var(--led-red)' : estadoSync === 'guardando' ? 'var(--copper, #d97706)' : 'var(--led-green)' }}>
                {estadoSync === 'error' ? '⚠ Sin conexión, se reintentará' : estadoSync === 'guardando' ? '☁ Guardando…' : '☁ Guardado'}
              </span>
              {' · '}<Link href="/dashboard">← Mis fixtures</Link>
            </p>
          </div>
            <div className="flex gap-1">
            <button onClick={copiarLink} className="btn btn-secondary btn-small">
              🔗 {baseUrl}/publico?h={torneo.comparteHash}
            </button>
            <Link href={`${baseUrl}/publico?h=${torneo.comparteHash}`} target="_blank" className="btn btn-secondary btn-small">
              👁 Ver Público
            </Link>
          </div>
        </div>

        <div className="tabs">
          <button className={`tab ${tab === 'equipos' ? 'active' : ''}`} onClick={() => setTab('equipos')}>
            👥 Equipos ({torneo.equipos.length})
          </button>
          <button className={`tab ${tab === 'partidos' ? 'active' : ''}`} onClick={() => setTab('partidos')}>
            ⚽ Partidos ({torneo.partidos.length})
          </button>
          <button className={`tab ${tab === 'tabla' ? 'active' : ''}`} onClick={() => setTab('tabla')}>
            📊 Tabla
          </button>
        </div>

        {tab === 'equipos' && (
          <div>
            <div className="flex justify-between items-center mb-3">
              <h2>Equipos</h2>
              <button className="btn btn-primary btn-small" onClick={() => setShowModalEquipo(true)}>
                ➕ Agregar
              </button>
            </div>

            {torneo.equipos.length === 0 ? (
              <div className="empty-state">
                <p>Agrega los equipos para generar el fixture</p>
              </div>
            ) : (
              <div className="torneos-grid">
                {torneo.equipos.map(eq => (
                  <div key={eq.id} className="card">
                    <div className="flex items-center gap-2 mb-2">
                      <span style={{ width: 16, height: 16, background: eq.color, borderRadius: 4, display: 'inline-block' }} />
                      <strong>{eq.nombre}</strong>
                    </div>
                    <p className="text-muted" style={{ fontSize: '0.85rem' }}>
                      {eq.estadisticas.jugados} jugados · {eq.estadisticas.puntos} pts
                    </p>
                    <button 
                      onClick={() => eliminarEquipo(eq.id)} 
                      className="btn btn-danger btn-small mt-2"
                      style={{ width: '100%' }}
                    >
                      🗑️ Eliminar
                    </button>
                  </div>
                ))}
              </div>
            )}

            {torneo.equipos.length >= 2 && torneo.partidos.length === 0 && (
              <button className="btn btn-success w-full mt-3" style={{ justifyContent: 'center' }} onClick={generarFixture}>
                ⚡ Generar Fixture ({torneo.formato})
              </button>
            )}
          </div>
        )}

        {tab === 'partidos' && (
          <div>
            <h2 className="mb-3">Partidos</h2>
            {torneo.partidos.length === 0 ? (
              <div className="empty-state">
                <p>Genera el fixture desde la pestaña Equipos</p>
              </div>
            ) : torneo.formato === 'eliminacion' ? (
              <LlaveEliminacion
                partidos={torneo.partidos}
                faseActual=""
                onActualizarMarcador={(id, gl, gv) => registrarResultado(id, gl, gv)}
                onIniciarPartido={iniciarPartidoUI}
                onPasarEntreTiempo={pasarEntreTiempoUI}
                onIniciarSegundoTiempo={iniciarSegundoTiempoUI}
                onTerminarPartido={terminarPartidoUI}
              />
            ) : (
              torneo.partidos.map(partido => (
                <div key={partido.id} className="match-card">
                  <div className="match-teams">
                    <div className="match-team">
                      <span className="match-team-color" style={{ background: partido.colorLocal }} />
                      <span>{partido.nombreLocal}</span>
                    </div>
                    <div className="match-score" style={{ cursor: 'pointer' }} onClick={() => {
                      const gl = prompt(`Goles ${partido.nombreLocal}:`, String(partido.golesLocal));
                      const gv = prompt(`Goles ${partido.nombreVisitante}:`, String(partido.golesVisitante));
                      if (gl !== null && gv !== null) {
                        registrarResultado(partido.id, parseInt(gl) || 0, parseInt(gv) || 0);
                      }
                    }}>
                      {partido.golesLocal} - {partido.golesVisitante}
                    </div>
                    <div className="match-team">
                      <span>{partido.nombreVisitante}</span>
                      <span className="match-team-color" style={{ background: partido.colorVisitante }} />
                    </div>
                  </div>
                  <div className="match-meta">
                    <span className={`match-badge ${partido.estado}`}>
                      {partido.estado === 'finalizado' ? '✓' : partido.estado === 'en_vivo' ? '🔴' : '⏰'} {partido.fase}
                    </span>
                    <span>Jornada {partido.jornada}</span>
                    <input
                      type="time"
                      value={partido.hora || ''}
                      onChange={(e) => {
                        const actualizado = torneo.partidos.map(p =>
                          p.id === partido.id ? { ...p, hora: e.target.value } : p
                        );
                        guardar({ ...torneo, partidos: actualizado });
                      }}
                      style={{ background: 'transparent', border: '1px solid #00b4d8', color: '#fff', borderRadius: 4, padding: '2px 6px', fontSize: 12 }}
                    />
                    <select
                      value={partido.estado}
                      onChange={(e) => {
                        const actualizado = torneo.partidos.map(p =>
                          p.id === partido.id ? { ...p, estado: e.target.value as any } : p
                        );
                        guardar({ ...torneo, partidos: actualizado });
                      }}
                      style={{ background: 'transparent', border: '1px solid #00b4d8', color: '#fff', borderRadius: 4, padding: '2px 6px', fontSize: 12 }}
                    >
                      <option value="pendiente">Pendiente</option>
                      <option value="en_vivo">En Vivo</option>
                      <option value="finalizado">Finalizado</option>
                    </select>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'tabla' && (
          <div>
            <h2 className="mb-3">Tabla de Posiciones</h2>
            {equiposOrdenados.length === 0 ? (
              <div className="empty-state">
                <p>Agrega equipos para ver la tabla</p>
              </div>
            ) : (
              <table className="standings-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Equipo</th>
                    <th>JJ</th>
                    <th>JG</th>
                    <th>JE</th>
                    <th>JP</th>
                    <th>GF</th>
                    <th>GC</th>
                    <th>PTS</th>
                  </tr>
                </thead>
                <tbody>
                  {equiposOrdenados.map((eq, i) => (
                    <tr key={eq.id}>
                      <td className="pos-cell">{i + 1}</td>
                      <td>
                        <div className="team-cell">
                          <span className="team-color-dot" style={{ background: eq.color }} />
                          {eq.nombre}
                        </div>
                      </td>
                      <td>{eq.estadisticas.jugados}</td>
                      <td>{eq.estadisticas.ganados}</td>
                      <td>{eq.estadisticas.empatados}</td>
                      <td>{eq.estadisticas.perdidos}</td>
                      <td>{eq.estadisticas.golesFavor}</td>
                      <td>{eq.estadisticas.golesContra}</td>
                      <td className="points-cell">{eq.estadisticas.puntos}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {showModalEquipo && (
        <ModalAgregarEquipo onClose={() => setShowModalEquipo(false)} onAdd={agregarEquipo} />
      )}
    </div>
  );
}

function ModalAgregarEquipo({ onClose, onAdd }: { onClose: () => void; onAdd: (nombre: string, color: string) => void }) {
  const [nombre, setNombre] = useState('');
  const [color, setColor] = useState('#3b82f6');

  const colores = ['#3b82f6', '#22c55e', '#ef4444', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'];

  return (
    <div className="modal-overlay active" onClick={onClose}>
      <div className="modal-container" onClick={e => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>×</button>
        <h2 className="modal-title">➕ Agregar Equipo</h2>

        <form onSubmit={e => { e.preventDefault(); onAdd(nombre, color); }}>
          <div className="form-group">
            <label>Nombre del Equipo</label>
            <input type="text" value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Ej: Los Cracks" required />
          </div>

          <div className="form-group">
            <label>Color</label>
            <div className="flex gap-1" style={{ flexWrap: 'wrap' }}>
              {colores.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  style={{
                    width: 40, height: 40, background: c, border: color === c ? '3px solid white' : 'none',
                    borderRadius: 8, cursor: 'pointer'
                  }}
                />
              ))}
            </div>
            <input type="color" value={color} onChange={e => setColor(e.target.value)} style={{ marginTop: 8 }} />
          </div>

          <button type="submit" className="btn btn-primary w-full" style={{ justifyContent: 'center' }}>
            💾 Guardar
          </button>
        </form>
      </div>
    </div>
  );
}
