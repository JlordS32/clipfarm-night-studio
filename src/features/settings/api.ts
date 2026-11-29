import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { postJson, readJson } from '../../shared/api'
import { clipLayoutPreference } from '../../shared/clip-layout'
import { modelIdentifier } from '../../shared/model-identifier'
import { sourceQuality } from '../../shared/source-quality'

const settingsPath = '/v1/settings'
const slots = z.number().int().min(1).max(64)

export const operationalFields = z.object({
  editorial_enabled: z.boolean(),
  // Older backends do not send it; naming is on unless the owner turned it off.
  editorial_naming: z.boolean().optional(),
  // Older backends do not send it; live watching is then unavailable here.
  live_enabled: z.boolean().optional(),
  default_model: z.string().regex(modelIdentifier, 'Choose a model.'),
  default_clip_layout: clipLayoutPreference.optional(),
  // Older backends do not send it.
  source_quality: sourceQuality.optional(),
  manual_max_clips: z.number().int().min(1, 'Keep at least 1 moment.').max(200, 'Keep at most 200 moments.'),
  max_running_scans: z.number().int().min(1, 'Allow at least 1 scan.').max(8, 'Allow at most 8 scans.'),
  max_running_prepare: slots,
  max_running_render: slots,
  max_running_media: slots,
})
const settings = z.object({
  operational: operationalFields.extend({ editorial_runtime: z.string().optional() }),
  editorial_models: z.array(z.object({ id: z.string(), label: z.string() })).optional(),
  environment: z.object({
    database: z.string(),
    api_token_configured: z.boolean(),
    twitch_credentials_configured: z.boolean(),
    storage_limit_bytes: z.number(),
    upload_limit_bytes: z.number(),
    editorial_runtime: z.string(),
    detector_id: z.string(),
    ranker_id: z.string(),
  }),
})

export type OperationalSettings = z.infer<typeof operationalFields>
export type Settings = z.infer<typeof settings>

export const settingsQuery = queryOptions({
  queryKey: ['settings'],
  queryFn: ({ signal }) => readJson(settingsPath, settings, signal),
})

export function saveSettings(changes: Partial<OperationalSettings>) {
  return postJson(settingsPath, settings, changes)
}
