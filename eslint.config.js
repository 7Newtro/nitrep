// @ts-check
// ESLint Flat Config (ESLint 9) — Telin NIT Operational Report Intelligence Dashboard
// Stack: React 19 + TypeScript 7 (native) + Vite 8 + Express + Web Workers.
// Catatan: typescript-eslint dipasang non-type-aware karena TS 7 (native preview)
// belum didukung peer typescript-eslint (<6.1.0). Lint tetap efektif tanpa type-info.
import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist/**', 'build/**', 'coverage/**', 'node_modules/**'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended, // non-type-aware: aman untuk TS 7
  {
    files: ['src/**/*.{ts,tsx}', 'server.ts', 'tests/**/*.{ts,cjs}'],
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.worker,
      },
    },
    rules: {
      // Aturan lint non-type-aware paling bernilai untuk codebase ini
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-console': 'off',
    },
  },
);
