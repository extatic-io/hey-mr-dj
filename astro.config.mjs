import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';

const env = loadEnv(process.env.NODE_ENV || 'development', process.cwd(), '');
const origin = new URL(process.env.SITE_URL || env.SITE_URL || 'http://localhost:4321');
if (origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash ||
    (origin.protocol !== 'https:' && origin.origin !== 'http://localhost:4321')) {
  throw new Error('SITE_URL must be a public HTTPS origin, or http://localhost:4321 for local builds.');
}
if (process.env.WORKERS_CI && origin.hostname === 'localhost') {
  throw new Error('Set SITE_URL to the public Worker origin in Workers Builds.');
}

export default defineConfig({
  output: 'static',
  site: origin.origin,
  trailingSlash: 'always',
  build: { format: 'directory' },
});
