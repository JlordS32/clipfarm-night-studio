import type { Platform } from './platform'

export type MarkPlatform = Platform | 'tiktok' | 'facebook' | 'instagram'
const names: Record<MarkPlatform, string> = {
  youtube: 'YouTube', twitch: 'Twitch', tiktok: 'TikTok', facebook: 'Facebook', instagram: 'Instagram',
}
const tiktokNote = 'M13.2 5.5h2.3c.2 1.6 1.3 2.8 2.9 3v2.3a5.6 5.6 0 0 1-2.9-.9v4.6a4.3 4.3 0 1 1-4.3-4.3h.5v2.4a1.9 1.9 0 1 0 1.5 1.9z'

// Each platform's own mark in its own colour: the one place these brand colours appear, as identity, never on chrome.
export function PlatformMark({ platform, size = 16 }: { platform: MarkPlatform; size?: number }) {
  const frame = { width: size, height: size, viewBox: '0 0 24 24', role: 'img', 'aria-label': names[platform], className: 'shrink-0' }
  switch (platform) {
    case 'youtube': return <svg {...frame}>
      <rect x="1" y="4.5" width="22" height="15" rx="4.5" fill="#ff0033" />
      <path d="M10 8.6v6.8l5.8-3.4z" fill="#fff" />
    </svg>
    case 'tiktok': return <svg {...frame}>
      <rect x="1" y="1" width="22" height="22" rx="6" fill="#010101" />
      <path d={tiktokNote} fill="#25f4ee" transform="translate(-.6 -.4)" />
      <path d={tiktokNote} fill="#fe2c55" transform="translate(.6 .4)" />
      <path d={tiktokNote} fill="#fff" />
    </svg>
    case 'facebook': return <svg {...frame}>
      <circle cx="12" cy="12" r="11" fill="#0866ff" />
      <path d="M13.3 23v-7.7h2.6l.4-3h-3v-1.9c0-.9.3-1.5 1.5-1.5h1.6V6.2a21 21 0 0 0-2.3-.1c-2.3 0-3.9 1.4-3.9 4v2.2H7.6v3h2.6V23z" fill="#fff" />
    </svg>
    case 'instagram': return <svg {...frame}>
      <rect x="1" y="1" width="22" height="22" rx="6.5" fill="#e1306c" />
      <rect x="5.5" y="5.5" width="13" height="13" rx="4" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="3.1" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="16.2" cy="7.8" r="1" fill="#fff" />
    </svg>
    case 'twitch': return <svg {...frame}>
      <path d="M4.3 2 2.5 6.6v13.6h4.6V23h2.6l2.8-2.8h3.7l5.3-5.3V2z" fill="#9146ff" />
      <path d="M19.6 13.8 16.9 16.5h-4.4l-2.4 2.4v-2.4H6.5V3.8h13.1z" fill="#fff" />
      <path d="M15.4 7.2h1.8v5.3h-1.8zm-4.8 0h1.8v5.3h-1.8z" fill="#9146ff" />
    </svg>
  }
}
