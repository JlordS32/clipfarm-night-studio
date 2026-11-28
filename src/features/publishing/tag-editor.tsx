import { useState, type KeyboardEvent } from 'react'
import { RotateCcw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'

// YouTube's limits: 30 tags, 100 characters each, 500 in all, where a tag with a space counts its quotes too.
const maximumTags = 30
const maximumTagLength = 100
const maximumTotal = 500

function tagsLength(tags: string[]) {
  return tags.reduce((total, tag, index) => total + tag.length + (tag.includes(' ') ? 2 : 0) + (index ? 1 : 0), 0)
}

function cleanTag(text: string) {
  return text.replace(/[#<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, maximumTagLength)
}

// Suggested tags the owner can remove, add to or reset, so the system proposes and the owner decides.
export function TagEditor({ tags, suggested, onChange }: { tags: string[]; suggested: string[]; onChange: (tags: string[]) => void }) {
  const [text, setText] = useState('')
  const total = tagsLength(tags)
  const changed = tags.join('\n') !== suggested.join('\n')

  function add(raw: string) {
    const additions = raw.split(',').map(cleanTag).filter(Boolean)
    const next = [...tags]
    for (const tag of additions) {
      if (next.length >= maximumTags || next.some((item) => item.toLowerCase() === tag.toLowerCase())) continue
      if (tagsLength([...next, tag]) > maximumTotal) break
      next.push(tag)
    }
    onChange(next)
    setText('')
  }

  function key(event: KeyboardEvent<HTMLInputElement>) {
    if ((event.key === 'Enter' || event.key === ',') && text.trim()) {
      event.preventDefault()
      add(text)
    } else if (event.key === 'Enter') {
      event.preventDefault()
    } else if (event.key === 'Backspace' && !text && tags.length) {
      onChange(tags.slice(0, -1))
    }
  }

  return <div className="grid gap-1.5">
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span id="publish-tags-label">Tags</span>
      {changed && <Button type="button" variant="ghost" size="sm" className="h-6 px-1.5 text-xs text-muted-foreground"
        onClick={() => onChange(suggested)}><RotateCcw aria-hidden="true" />Use suggested tags</Button>}
    </div>
    <div className="tag-field" role="group" aria-labelledby="publish-tags-label">
      <ul className="contents">
        {tags.map((tag) => <li key={tag} className="tag-chip">
          <span>{tag}</span>
          <button type="button" aria-label={`Remove tag ${tag}`} onClick={() => onChange(tags.filter((item) => item !== tag))}><X aria-hidden="true" /></button>
        </li>)}
      </ul>
      <input aria-label="Add a tag" value={text} placeholder={tags.length ? 'Add a tag' : 'Add tags, separated by commas'}
        onChange={(event) => setText(event.target.value)} onKeyDown={key} onBlur={() => { if (text.trim()) add(text) }} />
    </div>
    <p className="text-xs text-muted-foreground tabular-nums">
      Suggested from your channel’s defaults, the streamer and the AI editor. {tags.length} of {maximumTags} tags · {total} of {maximumTotal} characters
    </p>
  </div>
}
