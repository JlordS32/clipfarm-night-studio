import { useQuery } from '@tanstack/react-query'
import { editorialProvidersQuery, type EditorialProvider } from './editorial-api'

const codexModels = [
  { value: 'gpt-5.6-sol', label: 'GPT-5.6 Sol', hint: 'Recommended for clip editing' },
  { value: 'gpt-5.6-terra', label: 'GPT-5.6 Terra', hint: 'Balanced, lighter on usage' },
  { value: 'gpt-5.6-luna', label: 'GPT-5.6 Luna', hint: 'Fast, for bulk picks' },
  { value: 'gpt-6-astra', label: 'GPT-6 Astra', hint: 'For tough editorial calls, heaviest on usage' },
  { value: 'gpt-5.5', label: 'GPT-5.5', hint: 'General-purpose editing' },
  { value: 'gpt-5.2', label: 'GPT-5.2', hint: 'Earlier model for cuts and captions' },
] as const
export const defaultEditorialModel = codexModels[0].value
const claudeHints: Readonly<Record<string, string>> = {
  'claude-sonnet-5-5': 'Balanced for everyday edits',
  'claude-opus-5-5': 'For nuanced editorial calls',
  'claude-haiku-5-5': 'Fast, for bulk picks',
}

export function useEditorialModelOptions(
  configured: string, additionalModels: readonly { id: string; label: string }[] = [], enabled = true,
) {
  const query = useQuery({ ...editorialProvidersQuery, enabled })
  const providers = query.isError ? [] : query.data?.providers ?? []
  const usable = (provider: EditorialProvider) => provider.signed_in === true && provider.version_matches && provider.runtimes.length > 0
  const signedIn = (id: EditorialProvider['provider']) =>
    providers.some(provider => provider.provider === id && usable(provider))
  const claudeModels = additionalModels.map(({ id, label }) => ({
    value: id, label, hint: claudeHints[id] ?? 'Claude Code editorial model',
  }))
  const options = [
    ...(signedIn('codex') ? codexModels : []),
    ...(signedIn('claude') ? claudeModels : []),
  ]
  // Codex validates custom catalog IDs at runtime. Claude requires an advertised ID.
  if (signedIn('codex') && !configured.toLowerCase().startsWith('claude-')
    && !codexModels.some(option => option.value === configured)) {
    options.unshift({ value: configured, label: configured, hint: 'Saved editorial model' })
  }
  const available = (model: string | null) => options.some(option => option.value === model)
  const placeholder = query.isPending ? 'Checking accounts…'
    : query.isError || providers.some(provider => provider.signed_in !== false && !usable(provider)) && !options.length
      ? 'Check account status'
      : options.length ? 'Choose a model' : 'Sign in to choose'

  return {
    options, available, placeholder,
    preferredModel: available(configured) ? configured : options[0]?.value ?? '',
  }
}
