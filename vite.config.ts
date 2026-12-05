import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Local backend target. Override with VITE_API_PROXY when port 5000 is taken
// (macOS AirPlay Receiver listens there by default).
const apiProxyTarget = process.env.VITE_API_PROXY || 'http://localhost:5000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5177,
    proxy: {
      '/api': apiProxyTarget,
    },
  },
})
