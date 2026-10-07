import { defineConfig } from 'vitest/config'

/*
 * One project until a second runtime exists. A test file whose name matches no pattern here does not run —
 * `pnpm check` `test-naming` fails it. Add `worker` (Cloudflare `workerd`) with the first Worker binding, and
 * `contract` with the first connector. Gherkin journeys live under `e2e/` and run with `pnpm test:e2e`.
 */
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: [
            'apps/*/src/**/*.test.ts',
            'packages/*/src/**/*.test.ts',
            'scripts/**/*.test.ts',
            'packages/*/scripts/**/*.test.ts',
          ],
          exclude: ['**/node_modules/**'],
          environment: 'node',
        },
      },
    ],
  },
})
