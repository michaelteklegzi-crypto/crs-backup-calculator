import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { renameSync, existsSync } from 'fs'

// Production hosting serves the company site at "/" on crs-worldwide.com, so the
// calculator's page is published as app.html (see vercel.json). Dev and preview are unchanged.
const calculatorAsAppHtml = {
  name: 'calculator-as-app-html',
  apply: 'build',
  closeBundle() {
    if (process.env.KEEP_INDEX_HTML) return
    if (existsSync('dist/index.html')) renameSync('dist/index.html', 'dist/app.html')
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), calculatorAsAppHtml],
  base: '/',
  build: {
    outDir: 'dist'
  }
})
