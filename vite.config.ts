import { defineConfig } from 'vite'
export default defineConfig({ base: './', server: { allowedHosts: ['.preview.chatgpt.site'] } })
