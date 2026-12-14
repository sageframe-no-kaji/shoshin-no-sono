/**
 * The zoom to a work (ho-08.58 Decision 3): the ground at ZOOM with the work
 * centred, stopped at the sheet's edge; the furniture's boxes carried onto the
 * zoomed ground; the transform as CSS.
 */
import { describe, it, expect } from 'vitest';
import {
  ZOOM, ZOOM_MS, ZOOM_BAR, WHOLE, zoomView, onSheet, viewCentre, toGround, zoomedReserves, viewTransform, typeScaleFor, zoomLabel,
} from '../src/zoom.js';

const SHEET = { width: 1000, height: 620 };

describe('the landed zoom', () => {
  it('is 2×, eased over half a second', () => {
    expect(ZOOM).toBe(2);
    expect(ZOOM_MS).toBe(500);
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

describe('the furniture over a zoomed ground', () => {
  it('carries a sheet box into the ground under the view', () => {
    const v = { scale: 2, tx: -200, ty: -100 };
    expect(toGround({ x: 0, y: 0, w: 100, h: 40 }, v)).toEqual({ x: 100, y: 50, w: 50, h: 20 });
    expect(toGround({ x: 10, y: 20, w: 30, h: 40 }, WHOLE)).toEqual({ x: 10, y: 20, w: 30, h: 40 });
  });

  it('reserves the furniture and the whole-map bar', () => {
    const v = { scale: 2, tx: -200, ty: -100 };
    const boxes = zoomedReserves([{ x: 600, y: 0, w: 400, h: 200 }], v);
    expect(boxes).toEqual([
      { x: 400, y: 50, w: 200, h: 100 },
      toGround(ZOOM_BAR, v),
    ]);
  });
});

describe('the transform and the type', () => {
  it('writes the view as CSS, and the whole map as none', () => {
    expect(viewTransform(WHOLE)).toBe('none');
    expect(viewTransform({ scale: 2, tx: -123.4567, ty: 0 })).toBe('translate(-123.457px, 0px) scale(2)');
  });

  it('counter-scales the type by the zoom', () => {
    expect(typeScaleFor(zoomView({ x: 1, y: 1 }, SHEET))).toBe(0.5);
    expect(typeScaleFor(WHOLE)).toBe(1);
  });
});
