# surfaces

Owns how people and other systems reach the product: UI screens, API routes, CLI commands. Thin: a surface reads
the input, calls core through adapters, and renders the result. A rule found here belongs in core. Files are
capped at 150 lines.
Imports: contracts, core, adapters.
