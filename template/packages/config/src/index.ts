/** The environments a build can target. Dev, staging and production differ only in bindings and secrets. */
export type Environment = 'dev' | 'staging' | 'production'

/** What every app's `Env` carries, whatever its bindings. */
export interface ProjectEnv {
  readonly ENVIRONMENT: Environment
}
