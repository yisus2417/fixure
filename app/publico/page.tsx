'use client';

import { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Torneo } from '@/lib/types';
import { calcularEstadisticas, ordenarEquipos, ajustarReloj } from '@/lib/fixture';
import { obtenerTorneoPublico, escucharCambios } from '@/lib/db';
import { supabaseConfigurado } from '@/lib/supabase';
import LlaveEliminacion from '@/components/LlaveEliminacion';
import AvisoConfig from '@/components/AvisoConfig';

/** Respaldo por si se pierde la conexión en tiempo real. */
const REFRESCO_RESPALDO_MS = 15000;

export default function PaginaPublica() {
  return (
    <Suspense fallback={null}>
      <VistaPublicaDesdeUrl />
    </Suspense>
  );
}

function VistaPublicaDesdeUrl() {
  const hash = useSearchParams().get('h') ?? '';
  return <VistaPublica key={hash} hash={hash} />;
}

function VistaPublica({ hash }: { hash: string }) {
  const [base, setBase] = useState<Torneo | null>(null);
  const [recibidoEn, setRecibidoEn] = useState(0);
  const [ahora, setAhora] = useState(Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const cargandoRef = useRef(false);
  const pendienteRef = useRef(false);

  const cargarTorneo = useCallback(async () => {
    if (cargandoRef.current) {
      pendienteRef.current = true;
      return;
    }
    cargandoRef.current = true;
    try {
      do {
        pendienteRef.current = false;
        const t = await obtenerTorneoPublico(hash);
        setBase(t ? { ...t, equipos: calcularEstadisticas(t.equipos, t.partidos) } : null);
        setRecibidoEn(Date.now());
        setError(null);
      } while (pendienteRef.current);
    } catch (e) {
      console.error('Error al cargar el torneo:', e);
      setError('No se pudo cargar el fixture. Revisa tu conexión.');
    } finally {
      cargandoRef.current = false;
      setLoading(false);
    }
  }, [hash]);

  useEffect(() => {
    if (!supabaseConfigurado) return;
    cargarTorneo();
    const dejar = escucharCambios(hash, cargarTorneo);
    const respaldo = setInterval(cargarTorneo, REFRESCO_RESPALDO_MS);
    const alVolver = () => { if (document.visibilityState === 'visible') cargarTorneo(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      dejar();
      clearInterval(respaldo);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [hash, cargarTorneo]);

  // El cronómetro corre en pantalla entre actualizaciones
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const torneo = base && { ...base, partidos: ajustarReloj(base.partidos, Math.min(8, (ahora - recibidoEn) / 1000)) };

  const copiarLink = () => {
    navigator.clipboard.writeText(window.location.href);
    alert('✓ Link copiado');
  };

  const compartirWhatsApp = () => {
    const texto = `⚽ Mira el fixture "${torneo?.nombre}" en vivo: ${window.location.href}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank');
  };

  if (!supabaseConfigurado) return <AvisoConfig />;

  if (loading) {
    return (
      <div className="public-page">
        <div className="public-container">
          <div className="text-center">
            <span className="loading" style={{ width: 40, height: 40 }} />
            <p className="mt-3">Cargando...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!torneo) {
    return (
      <div className="public-page">
        <div className="public-container">
          <div className="empty-state">
            <div className="empty-icon">🔍</div>
            <h3>{error ? 'Sin conexión' : 'Fixture no encontrado'}</h3>
            <p>{error ?? 'Este link no es válido o fue eliminado'}</p>
          </div>
        </div>
      </div>
    );
  }

  const equiposOrdenados = ordenarEquipos(torneo.equipos);

  return (
    <div className="public-page">
      <div className="public-container">
        <div className="public-header">
          <div className="hero-badge" style={{ marginBottom: '1rem' }}>
            <span>⚽ EN VIVO</span>
          </div>
          <h1 className="public-title">{torneo.nombre}</h1>
          <p className="text-muted">
            {torneo.formato} · {torneo.modalidad} · {torneo.equipos.length} equipos
          </p>

          <div className="public-share">
            <button className="share-btn" onClick={copiarLink}>
              🔗 Copiar Link
            </button>
            <button className="share-btn whatsapp" onClick={compartirWhatsApp}>
              💬 WhatsApp
            </button>
          </div>
        </div>

        <div className="tabs">
          <button className={`tab active`}>
            ⚽ Partidos
          </button>
        </div>

        {torneo.partidos.length === 0 ? (
          <div className="empty-state">
            <p>Aún no hay partidos generados</p>
          </div>
        ) : torneo.formato === 'eliminacion' ? (
          <LlaveEliminacion
            partidos={torneo.partidos}
            faseActual=""
            soloLectura={true}
          />
        ) : (
          <div>
            {torneo.partidos.map(partido => (
              <div key={partido.id} className={`match-card ${partido.estado}`}>
                <div className="match-teams">
                  <div className="match-team">
                    <span className="match-team-color" style={{ background: partido.colorLocal }} />
                    <span>{partido.nombreLocal}</span>
                  </div>
                  <div className="match-score">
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
                  {partido.hora && <span>🕐 {partido.hora}</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
