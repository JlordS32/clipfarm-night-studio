import type { Platform } from './platform'

// Each platform's own mark in its own colour: the one place these brand colours appear, as identity, never on chrome.
export function PlatformMark({ platform, size = 16 }: { platform: Platform; size?: number }) {
  if (platform === 'youtube') {
    return <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="YouTube" className="shrink-0">
      <rect x="1" y="4.5" width="22" height="15" rx="4.5" fill="#ff0033" />
      <path d="M10 8.6v6.8l5.8-3.4z" fill="#fff" />
    </svg>
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="Twitch" className="shrink-0">
    <path d="M4.3 2 2.5 6.6v13.6h4.6V23h2.6l2.8-2.8h3.7l5.3-5.3V2z" fill="#9146ff" />
    <path d="M19.6 13.8 16.9 16.5h-4.4l-2.4 2.4v-2.4H6.5V3.8h13.1z" fill="#fff" />
    <path d="M15.4 7.2h1.8v5.3h-1.8zm-4.8 0h1.8v5.3h-1.8z" fill="#9146ff" />
  </svg>
}
