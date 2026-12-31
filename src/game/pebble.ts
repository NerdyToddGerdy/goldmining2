/** The shape of a rock in the pan: kept apart from the drawing so it can be checked on its own. */

const CORNERS = 9;

/**
 * An irregular outline for a pebble of about `size` radius, as polygon points around (0, 0).
 * The same `seed` (0..1) always gives the same stone, so it holds its shape from frame to frame.
 * Corners stay close to `size`, so what's drawn matches what can be clicked.
 */
export function pebbleOutline(seed: number, size: number): number[] {
  const turn = seed * Math.PI * 2;
  // Some stones lie flatter than others.
  const squash = 0.72 + 0.2 * fraction(seed * 7.13);
  const lean = fraction(seed * 3.77) * Math.PI;
  const points: number[] = [];
  for (let i = 0; i < CORNERS; i++) {
    const a = turn + (i / CORNERS) * Math.PI * 2;
    const r = size * (0.88 + 0.26 * fraction(seed * 31.7 + i * 0.618));
    const x = Math.cos(a - lean) * r;
    const y = Math.sin(a - lean) * r * squash;
    points.push(x * Math.cos(lean) - y * Math.sin(lean), x * Math.sin(lean) + y * Math.cos(lean));
  }
  return points;
}

function fraction(n: number): number {
  return n - Math.floor(n);
}
