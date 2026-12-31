import { describe, expect, it } from 'vitest';
import { pebbleOutline } from './pebble';

const radii = (points: number[]): number[] =>
  Array.from({ length: points.length / 2 }, (_, i) => Math.hypot(points[i * 2]!, points[i * 2 + 1]!));

describe('pebbleOutline', () => {
  it('holds its shape for the same seed and differs between seeds', () => {
    expect(pebbleOutline(0.3, 12)).toEqual(pebbleOutline(0.3, 12));
    expect(pebbleOutline(0.3, 12)).not.toEqual(pebbleOutline(0.8, 12));
  });

  it('stays close to the size that can be clicked', () => {
    for (let seed = 0; seed < 1; seed += 0.01) {
      for (const r of radii(pebbleOutline(seed, 10))) {
        expect(r).toBeGreaterThan(5);
        expect(r).toBeLessThan(12);
      }
    }
  });

  it('is irregular', () => {
    const r = radii(pebbleOutline(0.42, 10));
    expect(Math.max(...r) - Math.min(...r)).toBeGreaterThan(1);
  });
});
