/**
 * The opening, unchanged by its move (ho-08.56 Decision 3a): the tester's
 * entry file, run against a stub DOM and a virtual clock, writes the same
 * frames with the same timer delays, in the same order, as it did at
 * 4f9dc25, before the player left it for src/opening-player.js. The last
 * frame is the resting plate, unwrapped as in the identity proof.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { traceOpening } from './fixtures/trace-tester-opening.mjs';

/** @type {{ traces: Record<string, { trace: string, events: number }> }} */
const reference = JSON.parse(readFileSync(new URL('./fixtures/opening-reference.json', import.meta.url), 'utf8'));
const root = fileURLToPath(new URL('..', import.meta.url));

describe('the tester opening against its trace from before the move', () => {
  it.each(Object.keys(reference.traces))('seed %s plays the reference opening', async (seed) => {
    const { events, phases } = await traceOpening(root, Number(seed));
    expect(phases).toEqual(['rise', 'fill', 'writing', 'rest']);
    expect(events).toHaveLength(reference.traces[seed].events);
    expect(createHash('sha256').update(events.join('\n')).digest('hex')).toBe(reference.traces[seed].trace);
  }, 300_000);
});
