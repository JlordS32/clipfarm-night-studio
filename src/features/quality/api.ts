import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { readJson } from '../../shared/api'

const quality = z.object({
  recordings: z.number(),
  candidates: z.number(),
  picked_candidates: z.number(),
  clips: z.number(),
  reviewed_clips: z.number(),
  approved_clips: z.number(),
  pick_rate: z.number().nullable(),
  approval_rate: z.number().nullable(),
  clips_per_recording: z.number().nullable(),
})

export const qualityQuery = queryOptions({
  queryKey: ['quality'],
  queryFn: ({ signal }) => readJson('/v1/quality', quality, signal),
})
