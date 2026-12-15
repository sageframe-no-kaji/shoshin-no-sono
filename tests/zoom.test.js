/**
 * The zoom to a work (ho-08.58 Decision 3): the ground at ZOOM with the work
 * centred, stopped at the sheet's edge; the transform as CSS.
 */
import { describe, it, expect } from 'vitest';
import {
  ZOOM, WHOLE, zoomView, onSheet, viewCentre, viewTransform, zoomLabel,
} from '../src/zoom.js';

const SHEET = { width: 1000, height: 620 };

describe('the landed zoom', () => {
  it('is 2×', () => {
    expect(ZOOM).toBe(2);
    expect(zoomLabel()).toBe('2×');
    expect(zoomLabel(2.5)).toBe('2.5×');
  });
});

describe('zoomView', () => {
  it('centres a work well inside the sheet', () => {
    const p = { x: 480, y: 300 };
    const v = zoomView(p, SHEET);
    expect(v.scale).toBe(2);
    expect(onSheet(p, v)).toEqual({ x: 500, y: 310 });
    expect(viewCentre(v, SHEET)).toEqual(p);
  });

  it('stops at each edge rather than show beyond the sheet', () => {
    const corner = zoomView({ x: 20, y: 600 }, SHEET);
    expect(corner).toEqual({ scale: 2, tx: 0, ty: -620 });
    // The ground still covers the sheet: its far corner stands at the sheet's.
    expect(onSheet({ x: 1000, y: 620 }, corner).x).toBeGreaterThanOrEqual(1000);
    expect(onSheet({ x: 0, y: 0 }, corner).y).toBeLessThanOrEqual(0);
    const other = zoomView({ x: 990, y: 5 }, SHEET);
    expect(other).toEqual({ scale: 2, tx: -1000, ty: 0 });
    // Off-centre, toward its edge: the work is on the sheet but not centred.
    const at = onSheet({ x: 990, y: 5 }, other);
    expect(at.x).toBeGreaterThan(500);
    expect(at.x).toBeLessThanOrEqual(1000);
    expect(viewCentre(other, SHEET)).toEqual({ x: 750, y: 155 });
  });

  it('takes another factor, and never draws smaller than the sheet', () => {
    expect(zoomView({ x: 500, y: 310 }, SHEET, 4)).toEqual({ scale: 4, tx: -1500, ty: -930 });
    expect(zoomView({ x: 100, y: 100 }, SHEET, 0.5)).toEqual({ scale: 1, tx: 0, ty: 0 });
  });
});

describe('the transform', () => {
  it('writes the view as CSS, and the whole map as none', () => {
    expect(viewTransform(WHOLE)).toBe('none');
    expect(viewTransform({ scale: 2, tx: -123.4567, ty: 0 })).toBe('translate(-123.457px, 0px) scale(2)');
  });
});
