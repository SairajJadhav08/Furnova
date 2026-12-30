import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/',
  plugins: [react()],
  server: { proxy: { '/api': 'http://127.0.0.1:4000' } }, // the backend
  build: { chunkSizeWarningLimit: 800 }, // the 3D room loads separately, after the page
})
