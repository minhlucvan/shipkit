# @{{project}}/config

## What this is

Layer **L0**: typed runtime configuration, binding names, defaults and plan limits. Each app's `Env` derives from
here, and the env registry lists every variable and secret name, its kind and its owner, so a name is declared once
and generated into `.dev.vars.example` rather than remembered ([[eng-apps]]).

## Where to start

- `src/index.ts` holds the environment shape; the registry arrives with the first Worker binding.
- No I/O and no Cloudflare types: this package is read by every layer below an app.
- The owner skill is `{{project}}-package`.
