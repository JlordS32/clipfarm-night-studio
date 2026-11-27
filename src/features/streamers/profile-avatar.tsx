import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { CommandError } from '../../shared/feedback'
import { useToast } from '../../shared/use-toast'
import { setStreamerAvatar } from './api'

const iconSize = 128
const iconQuality = 0.8
const iconPrefix = 'data:image/webp;base64,'
const maxIconLength = 32768
const maxFileBytes = 10 * 1024 * 1024
const avatarFileTypes = 'image/jpeg,image/png,image/webp'
const avatarHosts = new Set(['yt3.ggpht.com', 'yt3.googleusercontent.com', 'static-cdn.jtvnw.net'])

function iconUrl(value?: string | null) {
  if (value?.startsWith(iconPrefix)) return value
  try {
    const url = new URL(value ?? '')
    if (url.protocol === 'https:' && avatarHosts.has(url.host) && !url.username && !url.password) return url.href
  } catch {
    return undefined
  }
}

function AvatarImage({ src }: { src: string }) {
  const [failed, setFailed] = useState(false)
  return !failed && <img className="absolute inset-0 size-full object-cover" src={src} alt=""
    decoding="async" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
}

export function ProfileAvatar({ name, url, large = false, hero = false, compact = false, tiny = false, platform }: {
  name: string; url?: string | null; large?: boolean; hero?: boolean; compact?: boolean; tiny?: boolean; platform?: string | null
}) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join('').toUpperCase()
  const src = iconUrl(url)
  const size = hero ? 'size-20 text-2xl' : large ? 'size-14 text-lg' : compact ? 'size-7 text-xs' : tiny ? 'size-5 text-[9px]' : 'size-10 text-sm'
  // The ring takes the colour of the streamer's main platform, so a profile reads as YouTube or Twitch at a glance.
  return <span aria-hidden="true" data-platform={platform ?? undefined} className={`profile-avatar relative grid shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-panel font-medium text-muted-foreground ${size}`}>
    {initials}
    {src && <AvatarImage key={src} src={src} />}
  </span>
}

async function prepareIcon(file: File) {
  if (file.size > maxFileBytes || !avatarFileTypes.split(',').includes(file.type)) return null
  const image = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = iconSize
    canvas.height = iconSize
    const context = canvas.getContext('2d')
    if (!context) return null
    const crop = Math.min(image.width, image.height)
    context.drawImage(image, (image.width - crop) / 2, (image.height - crop) / 2, crop, crop, 0, 0, iconSize, iconSize)
    const url = canvas.toDataURL('image/webp', iconQuality)
    return url.startsWith(iconPrefix) && url.length <= maxIconLength ? url : null
  } finally {
    image.close()
  }
}

export function AvatarEditor({ profileId, customized }: { profileId: string; customized: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const cache = useQueryClient()
  const notify = useToast()
  const [reading, setReading] = useState(false)
  const [inputError, setInputError] = useState(false)
  const save = useMutation({
    mutationFn: (avatar: string | null) => setStreamerAvatar(profileId, avatar),
    onSuccess: (_profile, avatar) => {
      void cache.invalidateQueries({ queryKey: ['streamers'] })
      notify({ text: avatar ? 'Profile icon updated' : 'Profile icon reset' })
    },
  })
  async function upload(file: File) {
    setReading(true)
    setInputError(false)
    save.reset()
    try {
      const icon = await prepareIcon(file)
      if (icon) save.mutate(icon)
      else setInputError(true)
    } catch {
      setInputError(true)
    } finally {
      setReading(false)
    }
  }
  const busy = reading || save.isPending
  return <div className="grid gap-2">
    <div className="flex flex-wrap items-center gap-2">
      <input hidden ref={input} type="file" accept={avatarFileTypes} aria-label="Upload profile icon" onChange={(event) => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) void upload(file)
      }} />
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? 'Saving icon…' : 'Upload icon'}
      </Button>
      {customized && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => {
        setInputError(false)
        save.mutate(null)
      }}>Reset icon</Button>}
    </div>
    {inputError && <p role="alert" className="text-sm text-destructive">Choose a valid JPG, PNG or WebP image under 10 MB.</p>}
    <CommandError error={save.error} />
  </div>
}
