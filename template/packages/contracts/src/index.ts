/**
 * @{{project}}/contracts — the shapes and ports that cross a boundary.
 *
 * A shape that crosses a package, process or runtime boundary is defined here once, as a zod schema with its
 * inferred type and a parse test. Nothing is defined yet: a shape arrives with the change that needs it, and the
 * barrel is append-only so parallel changes do not conflict (docs/engineering/eng-packages.md).
 */
