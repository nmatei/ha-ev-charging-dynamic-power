import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  canSplit,
  deleteSegment,
  moveBoundary,
  samePlan,
  setCurrent,
  setMode,
  splitSegment,
  type Segment,
} from '../src/plan.ts';

const plan = (): Segment[] => [
  { to: 30, mode: 'fast' },
  { to: 60, mode: 'pv_min', min_current: 8 },
  { to: 80, mode: 'pv_min', min_current: 6 },
  { to: 90, mode: 'pv_only' },
  { to: 100, mode: 'off' },
];
const ends = (p: Segment[]) => p.map((s) => s.to);

test('moving a boundary snaps to the step and never crosses a neighbour', () => {
  assert.deepEqual(ends(moveBoundary(plan(), 0, 42.4, 5)), [40, 60, 80, 90, 100]);
  assert.deepEqual(ends(moveBoundary(plan(), 0, 43, 5)), [45, 60, 80, 90, 100]);
  // Dragged far past the next boundary: stops 1 % before it.
  assert.deepEqual(ends(moveBoundary(plan(), 0, 95, 5)), [59, 60, 80, 90, 100]);
  assert.deepEqual(ends(moveBoundary(plan(), 1, -20, 5)), [30, 31, 80, 90, 100]);
  assert.deepEqual(ends(moveBoundary(plan(), 0, -20, 5)), [1, 60, 80, 90, 100]);
});

test('the end of the last segment cannot be moved, and no-ops keep identity', () => {
  const p = plan();
  assert.equal(moveBoundary(p, 4, 50, 5), p);
  assert.equal(moveBoundary(p, 0, 30, 5), p);
  assert.equal(moveBoundary(p, -1, 30, 5), p);
});

test('moving does not mutate the original plan', () => {
  const p = plan();
  moveBoundary(p, 0, 50, 5);
  assert.deepEqual(p, plan());
});

test('split cuts a segment in two with the same settings', () => {
  const next = splitSegment(plan(), 1, 5);
  assert.deepEqual(ends(next), [30, 45, 60, 80, 90, 100]);
  assert.deepEqual(next[1], { to: 45, mode: 'pv_min', min_current: 8 });
  assert.deepEqual(next[2], { to: 60, mode: 'pv_min', min_current: 8 });
});

test('split of a narrow segment falls back to the plain middle', () => {
  const narrow: Segment[] = [{ to: 2, mode: 'fast' }, { to: 100, mode: 'off' }];
  assert.deepEqual(ends(splitSegment(narrow, 0, 5)), [1, 2, 100]);
  const tiny: Segment[] = [{ to: 1, mode: 'fast' }, { to: 100, mode: 'off' }];
  assert.equal(canSplit(tiny, 0), false);
  assert.equal(splitSegment(tiny, 0, 5), tiny);
});

test('split stops at ten segments', () => {
  let p: Segment[] = [{ to: 100, mode: 'off' }];
  for (let i = 0; i < 20; i++) {
    // Always split the widest one, as a user filling the bar would.
    const widths = p.map((s, j) => s.to - (j ? p[j - 1].to : 0));
    p = splitSegment(p, widths.indexOf(Math.max(...widths)), 5);
  }
  assert.equal(p.length, 10);
  assert.equal(p[p.length - 1].to, 100);
  assert.ok(p.every((s, i) => s.to > (i ? p[i - 1].to : 0)));
});

test('delete hands the range to a neighbour and always ends at 100', () => {
  assert.deepEqual(ends(deleteSegment(plan(), 0)), [60, 80, 90, 100]);
  assert.equal(deleteSegment(plan(), 0)[0].mode, 'pv_min');
  const last = deleteSegment(plan(), 4);
  assert.deepEqual(ends(last), [30, 60, 80, 100]);
  assert.equal(last[3].mode, 'pv_only');
  const single: Segment[] = [{ to: 100, mode: 'off' }];
  assert.equal(deleteSegment(single, 0), single);
});

test('changing mode keeps only the current that mode uses', () => {
  assert.deepEqual(setMode(plan(), 0, 'pv_min')[0], { to: 30, mode: 'pv_min', min_current: 6 });
  assert.deepEqual(setMode(plan(), 1, 'fast')[1], { to: 60, mode: 'fast' });
  assert.deepEqual(setMode(plan(), 1, 'off')[1], { to: 60, mode: 'off' });
  const fixed = setCurrent(setMode(plan(), 0, 'grid_pv'), 0, '10');
  assert.deepEqual(setMode(fixed, 0, 'fast')[0], { to: 30, mode: 'fast', current: 10 });
});

test('currents are clamped to 6-32 A and can be cleared', () => {
  assert.equal(setCurrent(plan(), 1, '3')[1].min_current, 6);
  assert.equal(setCurrent(plan(), 1, '99')[1].min_current, 32);
  assert.equal(setCurrent(plan(), 1, '12.4')[1].min_current, 12);
  assert.equal(setCurrent(plan(), 1, '')[1].min_current, 6);
  assert.equal(setCurrent(plan(), 0, '16')[0].current, 16);
  assert.equal('current' in setCurrent(setCurrent(plan(), 0, '16'), 0, '')[0], false);
  const p = plan();
  assert.equal(setCurrent(p, 4, '10'), p); // "off" has no current
});

test('samePlan ignores key order and undefined currents', () => {
  const a: Segment[] = [{ to: 100, mode: 'fast', current: undefined }];
  const b: Segment[] = [{ mode: 'fast', to: 100 }];
  assert.equal(samePlan(a, b), true);
  assert.equal(samePlan(plan(), moveBoundary(plan(), 0, 35, 5)), false);
});
