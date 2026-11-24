import type { WebcamBox } from './api'

// The backend requires both sides to be at least this share of the frame.
export const smallestWebcamSide = 0.03

export type Point = { x: number; y: number }
export type Corner = { x: -1 | 1; y: -1 | 1 }

export function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value))
}

export function drawWebcamBox(from: Point, to: Point): WebcamBox {
  const width = Math.max(smallestWebcamSide, Math.abs(to.x - from.x))
  const height = Math.max(smallestWebcamSide, Math.abs(to.y - from.y))
  return {
    x: clamp(Math.min(from.x, to.x), 0, 1 - width),
    y: clamp(Math.min(from.y, to.y), 0, 1 - height),
    width,
    height,
  }
}

function resizeSide(start: number, size: number, offset: number, edge: -1 | 1) {
  if (edge === 1) {
    const fixedStart = Math.min(start, 1 - smallestWebcamSide)
    return [fixedStart, clamp(start + size + offset - fixedStart, smallestWebcamSide, 1 - fixedStart)] as const
  }
  const end = Math.max(smallestWebcamSide, start + size)
  const nextSize = clamp(end - start - offset, smallestWebcamSide, end)
  return [end - nextSize, nextSize] as const
}

export function adjustWebcamBox(box: WebcamBox, delta: Point, corner?: Corner): WebcamBox {
  if (!corner) return {
    ...box,
    x: clamp(box.x + delta.x, 0, 1 - box.width),
    y: clamp(box.y + delta.y, 0, 1 - box.height),
  }
  const [x, width] = resizeSide(box.x, box.width, delta.x, corner.x)
  const [y, height] = resizeSide(box.y, box.height, delta.y, corner.y)
  return { x, y, width, height }
}
