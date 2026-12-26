import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
export default defineConfig({
  root: 'frontend',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: {
      output: { manualChunks: { ethereum: ['ethers'], ui: ['react', 'react-dom'] } },
    },
  },
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:3080' } },
})
