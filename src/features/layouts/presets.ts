import type { LayoutSpec } from './api'

// Starting points that mirror the built-in layouts, plus a camera-in-the-corner arrangement, so a new layout
// begins from something that already renders well.
export const layoutPresets: { id: string; name: string; spec: LayoutSpec }[] = [
  {
    id: 'facecam-gameplay',
    name: 'Facecam + gameplay',
    spec: {
      version: 1,
      background: { kind: 'blur' },
      panels: [
        { source: 'webcam', frame: { x: 0, y: 0, width: 1080, height: 640 }, fit: 'cover' },
        { source: 'gameplay', frame: { x: 0, y: 640, width: 1080, height: 1280 }, fit: 'contain' },
      ],
      captions: { centre_y: 1480 },
    },
  },
  {
    id: 'facecam-title-gameplay',
    name: 'Facecam + title + gameplay',
    spec: {
      version: 1,
      background: { kind: 'fill' },
      panels: [
        { source: 'webcam', frame: { x: 0, y: 0, width: 1080, height: 700 }, fit: 'cover' },
        { source: 'gameplay', frame: { x: 0, y: 880, width: 1080, height: 1040 }, fit: 'cover' },
      ],
      band: { y: 700, height: 180, color: '#ffffff' },
      captions: { centre_y: 1480 },
    },
  },
  {
    id: 'camera-corner',
    name: 'Camera in a corner',
    spec: {
      version: 1,
      background: { kind: 'fill' },
      panels: [
        { source: 'gameplay', frame: { x: 0, y: 0, width: 1080, height: 1920 }, fit: 'cover' },
        { source: 'webcam', frame: { x: 620, y: 1140, width: 420, height: 420 }, fit: 'cover', border: { width: 6, color: '#ffffff' } },
      ],
      captions: { centre_y: 960 },
    },
  },
  {
    id: 'gameplay',
    name: 'Gameplay only',
    spec: {
      version: 1,
      background: { kind: 'fill' },
      panels: [{ source: 'gameplay', frame: { x: 0, y: 0, width: 1080, height: 1920 }, fit: 'cover' }],
      captions: { centre_y: 1380 },
    },
  },
]
