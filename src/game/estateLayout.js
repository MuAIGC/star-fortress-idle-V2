/**
 * Estate layout — canvas positions for heroes, buildings and resources.
 * Pure geometry; the renderer and click handling share this layout.
 *
 * Rings (outside the combat rings):
 *  - heroes     r=520, slowly orbiting
 *  - buildings  r=680, static slots
 *  - resources  r=840, static slots
 */
export const HERO_RING = 520;
export const BUILDING_RING = 680;
export const RESOURCE_RING = 840;
const MAX_PER_RING = 16; // display cap; overflow still functions

/**
 * @param meta game meta state
 * @param time seconds (drives hero orbit)
 * @returns Array<{ unit, kind: 'hero'|'building'|'resource', x, y, angle }>
 */
export function layoutEstate(meta, time) {
  const out = [];
  const place = (list, kind, radius, orbit) => {
    const shown = list.slice(0, MAX_PER_RING);
    shown.forEach((unit, i) => {
      const base = -Math.PI / 2 + (Math.PI * 2 * i) / shown.length;
      const a = orbit ? base + time * 0.06 : base;
      out.push({
        unit,
        kind,
        x: Math.cos(a) * radius,
        y: Math.sin(a) * radius,
        angle: a + Math.PI / 2,
      });
    });
  };
  place(meta.heroes, 'hero', HERO_RING, true);
  place(meta.buildings, 'building', BUILDING_RING, false);
  place(meta.resources, 'resource', RESOURCE_RING, false);
  return out;
}

/** Nearest layout unit to a world point, within grabRadius. */
export function unitAt(layout, wx, wy, grabRadius) {
  let best = null;
  let bestD2 = grabRadius * grabRadius;
  for (const item of layout) {
    const d2 = (item.x - wx) ** 2 + (item.y - wy) ** 2;
    if (d2 <= bestD2) {
      bestD2 = d2;
      best = item;
    }
  }
  return best;
}