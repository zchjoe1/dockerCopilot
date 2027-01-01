import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

const resolvePath = (rel: string) =>
  decodeURIComponent(new URL(rel, import.meta.url).pathname).replace(/^\/([A-Za-z]:\/)/, '$1')

export default defineConfig({
  base: '/',
  plugins: [tailwindcss()],
  resolve: {
    alias: {
      '@': resolvePath('./src'),
    },
  },
  esbuild: {
    jsx: 'automatic',
  },
  build: {
    outDir: resolvePath('../front'),
    emptyOutDir: true,
    assetsDir: 'assets',
    sourcemap: false,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:12712',
        changeOrigin: true,
      },
      '/src/config/image': {
        target: 'http://127.0.0.1:12712',
        changeOrigin: true,
      },
    },
  },
})
