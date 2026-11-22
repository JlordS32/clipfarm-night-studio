export const destinations = [
  { path: '/', label: 'Find moments', symbol: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5m6-6 5 3-5 3z' },
  { path: '/recordings', label: 'Recordings', symbol: 'M3 7h18v13H3z M6 4h12' },
  { path: '/clips', label: 'Clips', symbol: 'M4 6h16v14H4z M4 11h16 M8 6l3 5m3-5 3 5' },
  { path: '/settings', label: 'Settings', symbol: 'M3 7h18M3 17h18M9 4v6m7 4v6' },
] as const
export const quickAccessLimit = 2
export const keyboardShortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'
