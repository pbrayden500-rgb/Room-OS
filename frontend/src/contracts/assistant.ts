/**
 * Assistant contract. The assistant (simulated in Phase 4, an AI provider from
 * Phase 9) may only produce these validated application actions. It never runs shell
 * commands or arbitrary code (CLAUDE.md §4). Each action is executed through the same
 * RoomApi methods the UI uses.
 */
import { z } from 'zod'
import { DeviceId, EntityId, IsoTime, Percent, Routine, StatePatch } from './schemas'

export const AssistantAction = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('allLights'), power: z.boolean() }),
  z.strictObject({ type: z.literal('activateScene'), sceneId: EntityId }),
  z.strictObject({ type: z.literal('setDevice'), deviceId: DeviceId, patch: StatePatch }),
  z.strictObject({ type: z.literal('setRoomBrightness'), brightness: Percent }),
  z.strictObject({ type: z.literal('queryClimate') }),
  z.strictObject({ type: z.literal('queryLights') }),
  /** Routines are never saved by the assistant: it opens a draft for the owner to review. */
  z.strictObject({ type: z.literal('draftRoutine'), routine: Routine }),
])

export const AssistantActionResult = z.strictObject({
  action: AssistantAction,
  /**
   * proposed: not run; it changes more than one light, so the owner must press Run
   * (AI-04). done / partial / failed describe what was *sent*, never what the lights did.
   */
  status: z.enum(['done', 'partial', 'failed', 'draft', 'answered', 'proposed']),
  summary: z.string().max(240),
  commandIds: z.array(EntityId).max(32),
})

export const AssistantReply = z.strictObject({
  id: EntityId,
  at: IsoTime,
  text: z.string().max(1000),
  results: z.array(AssistantActionResult).max(8),
  suggestions: z.array(z.string().max(80)).max(6),
  /** True in Phase 4: a rule-based simulator, no AI service. */
  simulated: z.boolean(),
})

export const AssistantRequest = z.strictObject({
  text: z.string().trim().min(1).max(500),
  /**
   * Run these previously proposed actions instead of interpreting `text` again. They
   * are validated against the same whitelist; a draftRoutine is never accepted here.
   */
  run: z.array(AssistantAction).min(1).max(8).optional(),
})

export type AssistantAction = z.infer<typeof AssistantAction>
export type AssistantActionResult = z.infer<typeof AssistantActionResult>
export type AssistantReply = z.infer<typeof AssistantReply>
export type AssistantRequest = z.infer<typeof AssistantRequest>
