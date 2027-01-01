const P = {
  import: 'M12 3v11m-5-5 5 5 5-5M4 20h16', export: 'M12 15V4M7 9l5-5 5 5M4 20h16', cursor: 'M5 3l14 8-6 2-3 6z', box: 'M6 6h12v12H6zM4 4h4v4H4zM16 4h4v4h-4zM4 16h4v4H4zM16 16h4v4h-4z',
  pen: 'M4 20l3-9 7-7 6 6-7 7zM4 20l7-7M12.500 11.500a1 1 0 1 0-1.500 1.500', heal: 'M4 14 14 4a4.200 4.200 0 0 1 6 6L10 20a4.200 4.200 0 0 1-6-6zM9 9l6 6M12 9v0M15 12v0M9 12v0M12 15v0',
  stamp: 'M5 20h14M5 16h14v-3h-5c0-3 2-4 2-6a4 4 0 0 0-8 0c0 2 2 3 2 6H5z', brush: 'M20 4 10 14M9 13c-3 0-3 3-5 6 4 1 8 0 8-3z', eraser: 'M8 20 3 15 14 4l6 6-10 10zM8.500 9.500l6 6M8 20h12',
  scan: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 9h8v6H8z', lang: 'M3 6h11M8 4v2M12 6c-1 5-4 8-8 9M5 9c1 3 4 5 7 6M12 21l4.500-10L21 21M13.500 17.500h6', spark: 'M12 3l2 6 6 3-6 2-2 7-2-7-6-2 6-3z',
  undo: 'M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3', redo: 'M15 5l5 5-5 5M20 10H10a5 5 0 0 0 0 10h3', split: 'M4 5h16v14H4zM12 5v14', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7',
  save: 'M4 4h13l3 3v13H4zM8 4v5h7V4M7 20v-7h10v7', gear: 'M12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', al: 'M4 6h16M4 12h9M4 18h13', ac: 'M4 6h16M8 12h8M6 18h12', ar: 'M4 6h16M11 12h9M7 18h13',
  size: 'M4 19 10 5l6 14M6 14h8M20 8v11M18 10l2-2 2 2', lh: 'M11 6h10M11 12h10M11 18h10M5 5v14M3 7l2-2 2 2M3 17l2 2 2-2', wide: 'M12 7v10M8 7h8M5 9l-3 3 3 3M19 9l3 3-3 3', rot: 'M19 12a7 7 0 1 1-2-5l2 2M19 4v5h-5', tw: 'M4 5v14M20 5v14M7 12h10M9 10l-2 2 2 2M15 10l2 2-2 2',
  drop: 'M4 20l1-4 8-8 3 3-8 8zM12 6l6 6M14 8l3-4 3 3-4 3', rect: 'M4 6h16v12H4z', ellipse: 'M12 5c5 0 9 3 9 7s-4 7-9 7-9-3-9-7 4-7 9-7z', cloud: 'M7 18a4 4 0 0 1-1-7.800A5 5 0 0 1 15 8a4.500 4.500 0 0 1 3 10z', burst: 'M12 3l2 5 5-3-2 5 5 2-5 2 2 5-5-3-2 5-2-5-5 3 2-5-5-2 5-2-2-5 5 3z',
  round: 'M4 20V11a7 7 0 0 1 7-7h9', feather: 'M12 4a8 8 0 0 1 8 8M20 15l-1 2M16 19l-2 1M10 20l-2-1M5 17l-1-2M4 11l1-3M7 6l2-1', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3', unlock: 'M6 11h12v9H6zM8 11V7a4 4 0 0 1 7.500-1', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
};
export const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`;
export function putIcons(root) {
  for (const e of root.querySelectorAll('[data-i]')) { e.innerHTML = icon(e.dataset.i); if (e.title) e.setAttribute('aria-label', e.title); }
}
