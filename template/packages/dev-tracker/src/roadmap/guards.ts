import { coverage } from './coverage'
import { changeFormat } from './format'
import { structureFormat } from './format-structure'
import { goal } from './goal'

export const formatFindings = (root: string): string[] => [...structureFormat(root), ...changeFormat(root)]
export const coverageFindings = coverage
export const goalFindings = goal
