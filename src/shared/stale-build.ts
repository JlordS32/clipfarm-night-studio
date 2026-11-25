const reloadKey = 'night-studio:stale-build-reload'
// Long enough that a genuinely missing file shows its error instead of reloading in a loop.
const reloadGuardMs = 10_000

// A tab opened before a rebuild asks for code files that no longer exist. Reloading once fetches the new build.
export function reloadForStaleBuild(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined, reload: () => void, now = Date.now()) {
  try {
    const last = Number(storage?.getItem(reloadKey) ?? 0)
    if (now - last < reloadGuardMs) return false
    storage?.setItem(reloadKey, String(now))
  } catch {
    // Storage can be unavailable (private windows); a single reload is still the right move.
  }
  reload()
  return true
}

// Downloading every page in the background is skipped when the browser asks to save data.
export function shouldPreloadPages(connection: { saveData?: boolean } | undefined) {
  return !connection?.saveData
}
