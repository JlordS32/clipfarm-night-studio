export const recordingsDestination = { path: '/recordings', label: 'Recordings', symbol: 'M3 7h18v13H3z M6 4h12' } as const

export type Destination = { path: string; label: string; symbol: string }
export const dashboardDestination = { path: '/dashboard', label: 'Dashboard', symbol: 'M3 3v14h14 M7 13V9 M11 13V6 M15 13V4' }
export const settingsDestination = { path: '/settings', label: 'Settings', symbol: 'M3 7h18M3 17h18M9 4v6m7 4v6' }

export const destinationGroups: { title: string; items: Destination[] }[] = [
  { title: 'Library', items: [
    { path: '/', label: 'Find moments', symbol: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5m6-6 5 3-5 3z' },
    recordingsDestination,
    { path: '/gallery', label: 'Gallery', symbol: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z' },
    { path: '/streamers', label: 'Streamers', symbol: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75' },
  ] },
  { title: 'Production', items: [
    { path: '/automations', label: 'Automations', symbol: 'M12 2v4 M12 18v4 M4.93 4.93l2.83 2.83 M16.24 16.24l2.83 2.83 M2 12h4 M18 12h4 M4.93 19.07l2.83-2.83 M16.24 7.76l2.83-2.83' },
    { path: '/review', label: 'Review', symbol: 'M4 6h16v14H4z M4 11h16 M8 6l3 5m3-5 3 5' },
    { path: '/jobs', label: 'Clip jobs', symbol: 'M4 6h16 M4 12h16 M4 18h10' },
    { path: '/activity', label: 'Activity', symbol: 'M3 12h4l3-8 4 16 3-8h4' },
    { path: '/publishing', label: 'Publishing', symbol: 'M12 15V3 M7 8l5-5 5 5 M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4' },
    { path: '/archive', label: 'Archive', symbol: 'M3 4h18v4H3z M5 8v12h14V8 M10 12h4' },
  ] },
]

export const destinations = [dashboardDestination, ...destinationGroups.flatMap(group => group.items), settingsDestination]
export const keyboardShortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'
