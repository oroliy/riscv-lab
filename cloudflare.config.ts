import { defineConfig } from 'cf/config'
export default defineConfig({
  worker: {
    name: 'riscv-lab',
    compatibilityDate: '2026-12-12',
    observability: { enabled: true, traces: { enabled: true } },
  },
})
