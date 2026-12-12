import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The static demo (GitHub Pages) cannot send HTTP headers, so the built index.html carries its
// Content-Security-Policy in a <meta> tag. Only at build time: the dev server needs inline scripts.
// (frame-ancestors is not allowed in a <meta>; the Node server sends it as a real header.)
const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:",
  "connect-src 'self'", "font-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
].join('; ');

const cspMeta = {
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
  ],
};

export default defineConfig({
  plugins: [react(), cspMeta],
  base: './', // relative paths, so the build works inside any folder (GitHub Pages)
  server: {
    proxy: { '/api': 'http://127.0.0.1:3001' }, // during development, send API calls to the Node server
    fs: { allow: ['..'] }, // lets the client import ../shared/seed.json
  },
});
