// Strongly-typed SVG icon registry for AetherVectra 3D.

export const iconPaths = {
  camera: '<path d="M3 6h4l2-3h6l2 3h4v14H3Z"/><circle cx="12" cy="13" r="4"/>',
  needle: '<path d="m12 3 7 17-7-4-7 4z"/>',
  source: '<path d="M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18"/>',
  quad: '<circle cx="5" cy="5" r="3.5"/><circle cx="19" cy="5" r="3.5"/><circle cx="5" cy="19" r="3.5"/><circle cx="19" cy="19" r="3.5"/><path d="M5 5l14 14M5 19 19 5"/><rect x="9.5" y="8" width="5" height="8" rx="1.5" fill="currentColor"/>',
  heli: '<path d="M2 7l3 5h5l3-3h4q4 1 5 6l-2 2h-9l-3-3-5-1ZM8 5h13M14 5v4M12 17v3m6-3v3M9 20h11l2-1m-6-9v4h5M1 5l3 4M1 9l3-4"/>',
  rocket:
    '<path d="M8.5 16V9Q9 5 12 2q3 3 3.5 7v7zM8.5 11l-4 4v4l4-2m7-6 4 4v4l-4-2M11 19l1 3 1-3"/><circle cx="12" cy="9" r="1.5"/>',
  plane: '<path d="M12 2l2 7 8 5v2l-8-2v4l3 2v2l-5-1.5L7 22v-2l3-2v-4l-8 2v-2l8-5z"/>',
  airship: '<ellipse cx="11" cy="10" rx="9" ry="5.2"/><path d="M18.5 7.5 22 6v8l-3.5-1.5M8 15.2v2.3h6v-2.3"/>',
  transport: '<path d="M2 14h20l-2-3h-5l-4-5H8l2 5H5L3 9H2zM9 14l-1.5 5h3l2-5m5 0l1.5 3"/>',
  starship: '<path d="M12 2q4 4 4 10v7l3 2.5H5L8 19v-7q0-6 4-10zM8 14h8M10 19v3m4-3v3"/>',
  satellite:
    '<rect x="9" y="9" width="6" height="6" rx="1"/><path d="M2 10h5v4H2zM17 10h5v4h-5zM7 12h2m6 0h2M12 5v4m-2-4h4"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m-5 0 5-5"/>',
  audio: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
  wind: '<path d="M3 8h10a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-2-5M5 16h9a3 3 0 1 1-3 3"/>',
  book: '<path d="M12 6q-5-3-10-1v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
  mount: '<path d="M2 19 9 7l3 5 4-9 7 16zm11-9 4 2 2-2"/>',
  charge: '<rect x="2" y="6" width="18" height="12" rx="2"/><path d="M23 10v4M6 10v4m4-4v4m4-4v4"/>',
  motor: '<path d="M3 18a10 10 0 1 1 18 0M12 14l5-6"/><circle cx="12" cy="14" r="2"/>',
  tank: '<path d="M4 21V3h10v18M2 21h14M5 10h8m1 3h2q2 0 2 2v2a2 2 0 0 0 4 0V8l-4-4m4 6h-3V6"/>',
  up: '<path d="M12 17V3m-6 6 6-6 6 6M4 20h16"/>',
  down: '<path d="M12 3v13m6-6-6 6-6-6M4 20h16"/>',
  reset: '<path d="M3 5v6h6M3.2 11a9 9 0 1 1 2 7"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  pause: '<path d="M8 5v14m8 0V5" stroke-width="4"/>',
  play: '<path d="M6 4v16l14-8z" fill="currentColor"/>',
  graph: '<path d="M3 3v17h18M6 15l5-6 4 3 6-7"/>',
  force: '<path d="M5 19 19 5M10 5h9v9M5 7v12h12"/>',
  hold: '<circle cx="12" cy="12" r="8"/><path d="M8 12h8"/>',
  chute: '<path d="M2 11a10 10 0 0 1 20 0H2l10 11 10-11M12 2q-7 5 0 20 7-15 0-20"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
} as const;

export type IconName = keyof typeof iconPaths;

export function iconMarkup(name: IconName): string {
  return `<svg aria-hidden="true" viewBox="0 0 24 24">${iconPaths[name]}</svg>`;
}
