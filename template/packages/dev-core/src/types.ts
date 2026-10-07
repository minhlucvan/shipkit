export interface CheckOptions {
  /** Run the OpenSpec CLI to regenerate lifecycle skills and diff them. Slow, so tests turn it off. */
  generate: boolean
}

/** `warn` prints its findings and leaves the exit code alone; `block` fails the gate. Defaults to `block`. */
export type CheckMode = 'block' | 'warn'

export interface RepoCheck {
  name: string
  mode?: CheckMode
  /** What a green result does NOT prove. Printed with every result. */
  blindSpot: string
  run(root: string, opts: CheckOptions): string[]
}
