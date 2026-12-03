import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', testTimeout: 20000, hookTimeout: 20000, include: ['test/unit/**/*.test.{ts,tsx}'], setupFiles: ['test/soporte/vitest.ts'], reporters: ['default', 'junit'], outputFile: { junit: '../.local/evidencia/001/frontend-junit.xml' } },
});
