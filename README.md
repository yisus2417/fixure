# FutsalFixture ⚡

**Creador de fixtures de futsal con compartición via URL**

Plataforma web para crear fixtures de torneos de futsal de forma rápida y sencilla. Los resultados se comparten via link y se ven en tiempo real.

## ✨ Características

- ⚡ **Generación automática** de fixtures (liga, eliminación, grupos)
- 🔗 **Compartición via URL** - cualquier persona con el link puede ver los resultados
- 📊 **Tabla de posiciones** en tiempo real
- 📱 **100% responsive** - funciona en celulares
- ☁️ **Guardado en la nube** con cuenta (Supabase); el público no necesita cuenta
- 🇵🇪 **Hecho en Perú**

## 🧱 Arquitectura

- **Frontend:** Next.js 14 (desplegado en Vercel)
- **Backend:** [Supabase](https://supabase.com) — Postgres + Auth (email/contraseña) + Realtime
- Cada organizador solo ve/edita sus torneos (Row Level Security).
- El público ve el torneo con el link `/publico/<hash>` **sin cuenta**, y se actualiza en tiempo real.

## 🚀 Puesta en marcha (≈10 minutos)

### 1. Crear el proyecto en Supabase
1. Entra a [supabase.com](https://supabase.com) → **New project** (región: *South America (São Paulo)*, la más cercana a Perú).
2. Ve a **SQL Editor → New query**, pega todo el contenido de [`supabase/schema.sql`](supabase/schema.sql) y dale **Run**.
3. Ve a **Authentication → Sign In / Providers → Email**:
   - Para empezar rápido, desactiva **Confirm email** (si lo dejas activo, el correo gratuito de Supabase solo envía unos pocos emails por hora).
4. Ve a **Authentication → URL Configuration** y en **Site URL** pon la URL de Vercel (p. ej. `https://tu-app.vercel.app`).
5. Copia de **Project Settings → API**: la **Project URL** y la **anon / publishable key**.

### 2. Desarrollo local
```bash
cp .env.example .env.local   # y pega la URL y la anon key
npm install
npm run dev                  # http://localhost:3000
```

### 3. Desplegar en Vercel
1. Importa el repositorio en [vercel.com](https://vercel.com) → New Project.
2. En **Environment Variables** agrega `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `NEXT_PUBLIC_SITE_URL` (tu dominio de producción, p. ej. `https://fixure1.vercel.app`).
3. **Deploy** ✅

> **¿El link público pide iniciar sesión en Vercel?** Las URLs de *previsualización* (`fixure1-xxxx-jacm2.vercel.app`) están protegidas por Vercel. Comparte siempre el dominio de producción (`fixure1.vercel.app`). Si aun así lo pide: Vercel → Settings → **Deployment Protection** → desactiva **Vercel Authentication**.

> Si ya usabas la versión anterior, al entrar al dashboard aparecerá un botón **☁️ Importar** para subir a tu cuenta los torneos que quedaron guardados en el navegador (se conserva el mismo link público).

### ⚠️ Plan gratuito de Supabase
El proyecto se **pausa tras 7 días sin actividad**. Se reactiva desde el panel de Supabase con un clic. Si usas la app cada semana no pasa nada.

## 🏠 Alternativa: Supabase en tu servidor casero (CasaOS)

Supabase es open source, así que el **mismo código** funciona contra un Supabase auto-hospedado: solo cambian las dos variables de entorno.

```bash
git clone --depth 1 https://github.com/supabase/supabase
cd supabase/docker && cp .env.example .env   # cambia TODAS las contraseñas/secretos
docker compose up -d
```

Requisitos para que funcione desde internet: ~4 GB de RAM libres, exponerlo con **Cloudflare Tunnel** (evita abrir puertos y funciona aunque tu ISP use CGNAT) con HTTPS, y hacer respaldos de la base de datos. Por eso, para producción se recomienda el Supabase en la nube y dejar el servidor casero para pruebas.

## 📁 Estructura

```
futsalfixture/
├── app/                    # Next.js App Router
│   ├── page.tsx           # Landing page
│   ├── login/             # Login
│   ├── registro/          # Registro
│   ├── dashboard/         # Panel de usuario
│   ├── torneo/[id]/       # Gestión de torneo
│   └── publico/[hash]/    # Vista pública
├── lib/
│   ├── types.ts           # Tipos TypeScript
│   ├── fixture.ts         # Generador de fixtures
│   ├── supabase.ts        # Cliente de Supabase
│   ├── auth.ts            # Sesión / registro / login
│   └── db.ts              # Lectura/escritura de torneos + tiempo real
├── supabase/schema.sql    # Tablas y seguridad (ejecutar en Supabase)
└── vercel.json            # Config Vercel
```

## 🎨 Paleta de Colores (Ing. Electrónica)

| Color | Hex | Uso |
|-------|-----|-----|
| PCB Dark | `#0a1929` | Fondo principal |
| Circuit Blue | `#00b4d8` | Acento principal |
| LED Green | `#00f5a0` | Éxito / Destacados |
| LED Red | `#ff3860` | Error / Alerta |
| Copper | `#d97706` | Advertencia |

## 💡 Cómo funciona

1. **Regístrate** con email y contraseña.
2. **Crea un fixture**, agrega equipos y genera el calendario.
3. **Comparte** el link público: cualquiera lo ve sin cuenta.
4. **Tiempo real:** cada cambio (goles, inicio/fin de partido) aparece al instante en el link público; el cronómetro se sincroniza cada 5 s y corre suave en pantalla.

## 📝 Licencia

© 2024 FutsalFixture · Hecho con ⚡ en Perú 🇵🇪
