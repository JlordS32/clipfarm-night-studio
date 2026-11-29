import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useToast } from '../../shared/use-toast'
import { changeWatch, deleteRule, reorderRules, saveRule, setProfileAutomation, type RuleInput } from './api'

// Every change on the Automations page refreshes the page's own reads, since rules, watches and sessions move together.
export function useAutomationCommands() {
  const client = useQueryClient()
  const toast = useToast()
  const refresh = () => client.invalidateQueries({ queryKey: ['automations'] })

  const automate = useMutation({
    mutationFn: ({ profileId, enabled }: { profileId: string; enabled: boolean; name: string }) => setProfileAutomation(profileId, enabled),
    onSuccess: (_, { enabled, name }) => {
      toast({ text: enabled ? `Watching ${name} around the clock` : `Stopped watching ${name}`, tone: 'info' })
      void client.invalidateQueries({ queryKey: ['streamers'] })
    },
    onSettled: refresh,
  })
  const save = useMutation({
    mutationFn: ({ input, id }: { input: RuleInput; id?: string }) => saveRule(input, id),
    onSuccess: (rule, { id }) => toast({ text: id ? `Saved “${rule.name}”` : `Added “${rule.name}”` }),
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: ({ id }: { id: string; name: string }) => deleteRule(id),
    onSuccess: (_, { name }) => toast({ text: `Deleted “${name}”`, tone: 'info' }),
    onSettled: refresh,
  })
  const reorder = useMutation({ mutationFn: reorderRules, onSettled: refresh })
  const watchState = useMutation({
    mutationFn: ({ id, scope, enabled }: { id: string; scope: 'capture' | 'candidates'; enabled: boolean }) => changeWatch(id, scope, enabled),
    onSettled: refresh,
  })
  return { automate, save, remove, reorder, watchState }
}
