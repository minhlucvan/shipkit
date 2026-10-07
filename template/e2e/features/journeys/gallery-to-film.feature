@known-issue(add-the-template-gallery)
Feature: A visitor turns a template into a film
  The first journey the platform has: pick a template, fill its slots, keep the film.
  It is a RED until the gallery change ships, so its steps throw and it is excluded from the default run.

  Scenario: A signed-out visitor opens a template
    Given the gallery is available
    When a visitor opens the first template
    Then the template plays in the browser
