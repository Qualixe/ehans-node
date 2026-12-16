import path from 'node:path';
import type { NextConfig } from 'next';

// Monorepo root: lets Turbopack resolve workspace packages (@ehans/shared) and lets
// standalone output tracing include files outside apps/frontend.
const workspaceRoot = path.join(import.meta.dirname, '../..');

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image (enabled by the Dockerfile).
  // Off by default because standalone output needs symlink rights on Windows.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  outputFileTracingRoot: workspaceRoot,

  reactStrictMode: true,
  poweredByHeader: false,

  cacheComponents: true,

  experimental: {
    serverActions: {
      // admin product saves carry up to 20 images of 4 MB (the API enforces the per-file limit)
      bodySizeLimit: '90mb',
    },
  },
  partialPrefetching: true,

  turbopack: {
    root: workspaceRoot,
    rules: {
      '*.tailwind.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      // The shop's fonts may be loaded from other origins: the store's HTML emails use them.
      {
        source: '/assets/fonts/:file*',
        headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }],
      },
      // Storefront CSP: only rules that change nothing the shop does (no plugins, no injected
      // <base>, never framed: same as X-Frame-Options). /lp and /admin are left out: their srcdoc
      // frames show the admin's own HTML and would inherit the policy.
      ...['/', '/:path((?!admin(?:/|$)|lp(?:/|$)).+)'].map((source) => ({
        source,
        headers: [
          {
            key: 'Content-Security-Policy',
            value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'",
          },
        ],
      })),
    ];
  },
};

export default nextConfig;
