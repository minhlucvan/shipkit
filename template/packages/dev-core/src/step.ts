/**
 * The result of one gate step, as the runner records it. It lives here rather than in the gate's planner
 * because the report formatter prints it and does not know how a step is chosen (`add-dev-domain-standard`).
 */
export interface StepResult {
  name: string
  secs: number
  code: number
  output: string
}
