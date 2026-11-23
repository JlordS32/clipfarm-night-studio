import { z } from 'zod'

// The editor's latest verdict on a clip job: model-written text, shown as plain text only.
export const editorialVerdict = z.object({
  stage: z.string(),
  outcome: z.string().nullish(),
  reason: z.string(),
  concerns: z.array(z.string()).nullish(),
})

export type EditorialVerdict = z.infer<typeof editorialVerdict>

const verdictHeadings: Record<string, string> = {
  reject: 'Why the editor skipped it',
  keep: 'Why the editor kept it',
  accept: 'Why the editor kept it',
  needs_review: 'Why the editor wants your review',
  revise: 'Why the editor recut it',
}

export function verdictHeading(verdict: EditorialVerdict) {
  return verdictHeadings[verdict.outcome ?? ''] ?? "Editor's note"
}
