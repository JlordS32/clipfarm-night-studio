// Editorial models from the verified Codex CLI catalog that suit clip judgment. The backend still
// checks the catalog and the account plan; a model the plan lacks leaves the run blocked.
export const editorialModels = [
  { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol (recommended, tested)' },
  { id: 'gpt-5.6-terra', label: 'GPT-5.6 Terra (balanced, lighter on usage)' },
  { id: 'gpt-5.6-luna', label: 'GPT-5.6 Luna (fast, for bulk picks)' },
  { id: 'gpt-6-astra', label: 'GPT-6 Astra (most capable, heaviest on usage)' },
  { id: 'gpt-5.5', label: 'GPT-5.5' },
  { id: 'gpt-5.2', label: 'GPT-5.2' },
] as const
export const defaultEditorialModel = editorialModels[0].id

// Options for model dropdowns; an unknown configured model stays selectable instead of vanishing.
export function modelOptions(configured: string, additionalModels: readonly { id: string; label: string }[] = []) {
  const known = [...editorialModels, ...additionalModels].map((model) => {
    const [name, hint] = model.label.replace(/\)$/, '').split(' (')
    return { value: model.id, label: name, hint }
  })
  return known.some((option) => option.value === configured) ? known : [{ value: configured, label: configured }, ...known]
}
