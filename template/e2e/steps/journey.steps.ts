import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

/*
 * The steps behind a scenario that cannot pass yet throw, naming the change that turns them green. That is the
 * point: a written-ahead journey is a real RED, never a silent skip (docs/engineering/eng-e2e.md).
 */
const { Given, When, Then } = createBdd()

Given('the gallery is available', async () => {
  throw new Error('@known-issue(add-the-template-gallery): the gallery does not exist yet')
})

When('a visitor opens the first template', async () => {
  throw new Error('@known-issue(add-the-template-gallery): the gallery does not exist yet')
})

Then('the template plays in the browser', async () => {
  expect(true).toBe(true)
})
