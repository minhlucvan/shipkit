import { defineConfig } from '@playwright/test'
import { cucumberReporter, defineBddConfig } from 'playwright-bdd'

/*
 * `missingSteps: 'fail-on-gen'` is the safety property of this layout: a sentence in a feature file with no step
 * behind it fails generation before a browser starts, so a scenario written ahead of its code is a real RED rather
 * than a silent skip. A scenario that cannot go green yet is tagged @known-issue and its steps throw, naming the
 * change that turns it green (docs/engineering/eng-e2e.md).
 */
const testDir = defineBddConfig({
  features: 'features/**/*.feature',
  steps: ['steps/**/*.ts', 'fixtures/*.ts'],
  outputDir: '.features-gen',
  missingSteps: 'fail-on-gen',
  quotes: 'single',
})

export default defineConfig({
  testDir,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  timeout: 60_000,
  outputDir: 'reports/artifacts',
  reporter: [
    cucumberReporter('html', { outputFile: 'reports/flows.html', externalAttachments: true }),
    ['html', { outputFolder: 'reports/playwright', open: 'never' }],
    ['list'],
  ],
  use: {
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
})
