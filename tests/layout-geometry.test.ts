import { describe, expect, it } from 'vitest'
import { clampFrame, panelPicture, panelSource } from '../src/features/layouts/geometry'
import type { LayoutPanel } from '../src/features/layouts/api'

const source = { width: 1920, height: 1080 }

describe('layout geometry', () => {
  it('keeps frames on the canvas, at least the minimum size, in even pixels', () => {
    expect(clampFrame({ x: -40, y: 1901, width: 31, height: 3000 })).toEqual({ x: 0, y: 0, width: 64, height: 1920 })
    expect(clampFrame({ x: 1001, y: 3, width: 200, height: 101 })).toEqual({ x: 880, y: 4, width: 200, height: 102 })
  })

  it('covers a frame with the crop centred like the renderer', () => {
    const panel: LayoutPanel = { source: 'gameplay', frame: { x: 0, y: 0, width: 1080, height: 1920 }, fit: 'cover' }
    const { box, image } = panelPicture(panel, { x: 0, y: 0, width: 1, height: 1 }, source, 0.5)
    expect(box).toEqual({ left: 0, top: 0, width: 540, height: 960 })
    expect(image.height).toBeCloseTo(960)
    expect(image.width).toBeCloseTo(1706.67, 1)
    expect(image.left).toBeCloseTo(-(1706.67 - 540) / 2, 1)
  })

  it('contains a region whole and centres it', () => {
    const panel: LayoutPanel = { source: 'region', region: { x: 0.5, y: 0.5, width: 0.5, height: 0.5 },
      frame: { x: 0, y: 0, width: 960, height: 960 }, fit: 'contain' }
    const crop = panelSource(panel, undefined)!
    const { box, image } = panelPicture(panel, crop, source, 1)
    expect(box.width).toBeCloseTo(960)
    expect(box.height).toBeCloseTo(540)
    expect(box.top).toBeCloseTo(210)
    expect(image.left).toBeCloseTo(-960)
    expect(image.top).toBeCloseTo(-540)
  })

  it('has no picture for a webcam panel without a known box', () => {
    const panel: LayoutPanel = { source: 'webcam', frame: { x: 0, y: 0, width: 200, height: 200 }, fit: 'cover' }
    expect(panelSource(panel, undefined)).toBeUndefined()
    expect(panelSource(panel, { x: 0, y: 0, width: 0.2, height: 0.3 })).toEqual({ x: 0, y: 0, width: 0.2, height: 0.3 })
  })
})
