import { defineConfig } from 'vite';

// Vite 配置：产物使用相对路径，方便把 dist 复制到本地或 iPad 通过静态服务器打开。
export default defineConfig({
  base: '/pig-stable-house/',
  server: {
    host: true,
    port: 5173
  },
  preview: {
    host: true,
    port: 4173
  },
  build: {
    target: 'es2018',
    outDir: 'dist',
    assetsDir: 'assets',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/app.js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: (info) => {
          if (info.name && info.name.endsWith('.css')) {
            return 'assets/style.css';
          }
          return 'assets/[name][extname]';
        }
      }
    }
  }
});
