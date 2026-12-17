/** @type {import('next').NextConfig} */
const nextConfig = {
  // Sitio 100% estático (carpeta `out/`): se puede alojar en Cloudflare Pages o cualquier hosting.
  output: 'export',
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
}

module.exports = nextConfig
