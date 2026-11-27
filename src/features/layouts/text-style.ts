import type { CSSProperties } from 'react'
import type { LayoutSpec } from './api'
import { defaultCaptionSize, defaultFont, defaultTitleSize, fontFamily } from './fonts'

export type Typography = NonNullable<LayoutSpec['typography']>
export type TitleStyle = Typography['title']
export type CaptionStyle = Typography['captions']
export type TextCase = 'as_written' | 'upper' | 'lower'
export type TextAlign = 'left' | 'center' | 'right'

// Text styling bounds, matching the backend's.
export const textLimits = {
  stroke: 16, shadow: 12, minimumSpacing: -10, maximumSpacing: 40,
} as const
const defaultShadowOpacity = 61
// The automatic title look: an outline above the picture, none inside a band.
const automaticTitleStroke = 6
const automaticTitleShadow = 2
const percent = 100

const sharedDefaults = {
  bold: true, italic: false, opacity: percent, letter_spacing: 0,
  stroke_color: '#000000', shadow_color: '#000000', shadow_opacity: defaultShadowOpacity,
}
export const titleDefaults: Required<TitleStyle> = {
  ...sharedDefaults, font: defaultFont, size: defaultTitleSize,
  color: null, stroke_width: null, shadow_offset: null, case: 'as_written', align: 'center',
}
export const captionDefaults: Required<CaptionStyle> = {
  ...sharedDefaults, font: defaultFont, size: defaultCaptionSize,
  color: '#ffffff', highlight: '#ffe500', stroke_width: 7, shadow_offset: 3, case: 'upper',
}

// A layout's text with every field filled, so layouts saved before styling existed show today's look.
export function resolvedTypography(spec: LayoutSpec) {
  return {
    title: { ...titleDefaults, ...spec.typography?.title } as Required<TitleStyle>,
    captions: { ...captionDefaults, ...spec.typography?.captions } as Required<CaptionStyle>,
  }
}

function rgba(hex: string, opacity: number) {
  const channel = (start: number) => parseInt(hex.slice(start, start + 2), 16)
  return `rgba(${channel(1)},${channel(3)},${channel(5)},${opacity / percent})`
}

export function isDark(hex: string) {
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue < 0.5
}

// The CSS that draws text the way the renderer will: libass outlines grow outward, so the stroke is painted
// under the fill at twice the width.
export function textCss(style: Required<TitleStyle> | Required<CaptionStyle>, scale: number, inBand = false, bandColour?: string): CSSProperties {
  const title = !('highlight' in style)
  const colour = style.color ?? (inBand && bandColour ? (isDark(bandColour) ? '#ffffff' : '#000000') : '#ffffff')
  const stroke = style.stroke_width ?? (inBand ? 0 : automaticTitleStroke)
  const shadow = style.shadow_offset ?? (inBand ? 0 : automaticTitleShadow)
  return {
    fontFamily: fontFamily(style.font),
    fontSize: style.size * scale,
    color: colour,
    opacity: style.opacity / percent,
    fontWeight: style.bold ? 700 : 400,
    fontStyle: style.italic ? 'italic' : 'normal',
    letterSpacing: style.letter_spacing * scale,
    textTransform: style.case === 'upper' ? 'uppercase' : style.case === 'lower' ? 'lowercase' : 'none',
    WebkitTextStroke: stroke ? `${2 * stroke * scale}px ${style.stroke_color}` : '0',
    paintOrder: 'stroke fill',
    textShadow: shadow ? `${shadow * scale}px ${shadow * scale}px 0 ${rgba(style.shadow_color, style.shadow_opacity)}` : 'none',
    textAlign: title ? (style as Required<TitleStyle>).align : 'center',
  }
}
