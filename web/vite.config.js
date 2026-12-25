import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

const proxy = {
  '/api': {
    target: process.env.VITE_API_TARGET || 'http://localhost:4100',
    changeOrigin: true,
  },
};

/**
 * Inline the single stylesheet into index.html at build time.
 * The whole app shares one CSS file, so one fewer round trip before first paint
 * is worth more than the cacheable file it replaces.
 */
function inlineCss() {
  return {
    name: 'inline-css',
    enforce: 'post',
    apply: 'build',
    closeBundle() {
      const dist = path.resolve(__dirname, 'dist');
      const htmlPath = path.join(dist, 'index.html');
      if (!fs.existsSync(htmlPath)) return;
      let html = fs.readFileSync(htmlPath, 'utf8');
      html = html.replace(
        /<link[^>]+rel="stylesheet"[^>]*href="\/(assets\/[^"]+\.css)"[^>]*>/g,
        (match, href) => {
          const file = path.join(dist, href);
          if (!fs.existsSync(file)) return match;
          const css = fs.readFileSync(file, 'utf8');
          return `<style>${css}</style>`;
        }
      );
      fs.writeFileSync(htmlPath, html);
    },
  };
}

export default defineConfig({
  plugins: [react(), inlineCss()],
  server: { port: 5174, proxy },
  preview: { port: 4174, proxy },
  build: {
    target: 'es2020',
    cssCodeSplit: false,
    reportCompressedSize: true,
  },
});
