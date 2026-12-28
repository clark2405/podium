import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // Passes the page's questions on to the Python backend.
  server: { proxy: { '/api': 'http://localhost:8000' } },
})
