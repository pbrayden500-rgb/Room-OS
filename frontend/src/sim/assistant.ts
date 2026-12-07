/** Rule-based simulated assistant (completed in milestone M6). */
import type { AssistantAction } from '../contracts/assistant'

export interface ParsedIntent {
  actions: AssistantAction[]
  text: string
  suggestions: string[]
}

export function parseIntent(_text: string): ParsedIntent {
  return {
    actions: [],
    text: 'The simulated assistant arrives in milestone M6.',
    suggestions: [],
  }
}
