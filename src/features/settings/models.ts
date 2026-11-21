// Editorial models from the verified Codex CLI catalog that suit clip judgment. The backend still
// checks the catalog and the account plan; a model the plan lacks leaves the run blocked.
export const editorialModels = [
  { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol (recommended, tested)' },
  { id: 'gpt-5.6-terra', label: 'GPT-5.6 Terra (balanced, lighter on usage)' },
  { id: 'gpt-5.6-luna', label: 'GPT-5.6 Luna (fast, for bulk picks)' },
  { id: 'gpt-6-astra', label: 'GPT-6 Astra (most capable, heaviest on usage)' },
] as const
export const defaultEditorialModel = editorialModels[0].id
