import { describe, it, expect } from 'vitest';
import { LANDED_TUNERS, furnitureReserves, keyRect, roseRect, fieldOptsFor, townOptsFor } from '../src/landed.js';
import { TOWN_DEFAULTS } from '../src/settlements.js';
import { ARCHIPELAGO_DEFAULTS } from '../src/archipelago.js';
import { BRIDGE_DEFAULTS } from '../src/bridges.js';

describe('the landed plate (src/landed.js)', () => {
  it('reserves the cartouche, the face key and the wind rose at the landed scales', () => {
    const rects = furnitureReserves(LANDED_TUNERS);
    expect(rects).toHaveLength(3);
    expect(rects[1]).toEqual(keyRect(LANDED_TUNERS));
    expect(rects[2]).toEqual(roseRect(LANDED_TUNERS));
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(1000);
      expect(r.y + r.h).toBeLessThanOrEqual(620);
    }
  });

  it('a piece scaled to zero reserves nothing', () => {
    const none = { ...LANDED_TUNERS, cartoucheScale: 0, keyScale: 0, roseScale: 0 };
    expect(furnitureReserves(none)).toEqual([]);
    expect('reserves' in fieldOptsFor(none)).toBe(false);
  });

  it('the Cartographer options carry every dial, the datum and the reserves; the towns add the thresholds', () => {
    const f = fieldOptsFor(LANDED_TUNERS);
    expect(f.seaFraction).toBe(LANDED_TUNERS.waveThreshold);
    expect(f.blendExp).toBe(LANDED_TUNERS.blendExp);
    expect(f.reserves).toHaveLength(3);
    expect(townOptsFor(LANDED_TUNERS).thresholds).toEqual([LANDED_TUNERS.t1, LANDED_TUNERS.t2, LANDED_TUNERS.t3]);
  });

  it('the town dials are the same numbers as TOWN_DEFAULTS — the two move together', () => {
    for (const k of /** @type {const} */ (['boroughGap', 'boroughLane', 'boroughWeight', 'townSpacing', 'townShift', 'besideDist', 'shoreStandoff', 'riverSeat', 'riverBank', 'anchorBias', 'strengthFull', 'footOffset', 'elongK', 'contourFollow', 'density', 'extentScale', 'monasterySize', 'summitClear', 'townCeiling', 'summitShift', 'cityRows'])) {
      expect(LANDED_TUNERS[k], k).toBe(TOWN_DEFAULTS[k]);
    }
  });

  it('the archipelago\'s dials are the same numbers as ARCHIPELAGO_DEFAULTS — the two move together', () => {
    for (const [k, v] of Object.entries(ARCHIPELAGO_DEFAULTS)) expect(LANDED_TUNERS[k], k).toBe(v);
  });

  it('the bridge dials are the same numbers as BRIDGE_DEFAULTS — the two move together (ho-08.8)', () => {
    for (const [k, v] of Object.entries(BRIDGE_DEFAULTS)) expect(LANDED_TUNERS[k], k).toBe(v);
    expect(LANDED_TUNERS.bridges).toBe(1);
  });
});
