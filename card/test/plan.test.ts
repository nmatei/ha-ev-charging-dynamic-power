import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  canSplit,
  deleteSegment,
  fastLimit,
  moveBoundary,
  pvMinLabel,
  samePlan,
  setChargeMode,
  setCurrent,
  setGridAllowance,
  setHours,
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

test('moving a boundary snaps to the step and keeps both neighbours at least 5 % wide', () => {
  assert.deepEqual(ends(moveBoundary(plan(), 0, 42.4, 5)), [40, 60, 80, 90, 100]);
  assert.deepEqual(ends(moveBoundary(plan(), 0, 43, 5)), [45, 60, 80, 90, 100]);
  // Dragged far past the next boundary: stops 5 % before it.
  assert.deepEqual(ends(moveBoundary(plan(), 0, 95, 5)), [55, 60, 80, 90, 100]);
  assert.deepEqual(ends(moveBoundary(plan(), 1, -20, 5)), [30, 35, 80, 90, 100]);
  assert.deepEqual(ends(moveBoundary(plan(), 0, -20, 5)), [5, 60, 80, 90, 100]);
  // A 1 % step still cannot make a range narrower than 5 %.
  assert.deepEqual(ends(moveBoundary(plan(), 0, 58, 1)), [55, 60, 80, 90, 100]);
});

test('a range saved narrower than 5 % is widened by moving either of its limits', () => {
  const narrow = (): Segment[] => [
    { to: 45, mode: 'fast' },
    { to: 46, mode: 'off' },
    { to: 100, mode: 'pv_only' },
  ];
  assert.deepEqual(ends(moveBoundary(narrow(), 0, 45, 5)), [41, 46, 100]);
  assert.deepEqual(ends(moveBoundary(narrow(), 1, 46, 5)), [45, 50, 100]);
  // Squeezed between two limits with no room: nothing moves.
  const stuck: Segment[] = [{ to: 4, mode: 'fast' }, { to: 8, mode: 'off' }, { to: 100, mode: 'fast' }];
  assert.equal(moveBoundary(stuck, 0, 50, 5), stuck);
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

test('split needs room for two 5 % ranges', () => {
  const ten: Segment[] = [{ to: 10, mode: 'fast' }, { to: 100, mode: 'off' }];
  assert.deepEqual(ends(splitSegment(ten, 0, 5)), [5, 10, 100]);
  const nine: Segment[] = [{ to: 9, mode: 'fast' }, { to: 100, mode: 'off' }];
  assert.equal(canSplit(nine, 0), false);
  assert.equal(splitSegment(nine, 0, 5), nine);
  // A coarse step cannot push the cut closer than 5 % to an edge.
  const odd: Segment[] = [{ to: 12, mode: 'fast' }, { to: 100, mode: 'off' }];
  assert.deepEqual(ends(splitSegment(odd, 0, 25)), [5, 12, 100]);
});

test('split stops at ten segments, none under 5 %', () => {
  let p: Segment[] = [{ to: 100, mode: 'off' }];
  for (let i = 0; i < 20; i++) {
    // Always split the widest one, as a user filling the bar would.
    const widths = p.map((s, j) => s.to - (j ? p[j - 1].to : 0));
    p = splitSegment(p, widths.indexOf(Math.max(...widths)), 5);
  }
  assert.equal(p.length, 10);
  assert.equal(p[p.length - 1].to, 100);
  assert.ok(p.every((s, i) => s.to - (i ? p[i - 1].to : 0) >= 5));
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

test('charge mode is kept across modes except "no charging", and can be cleared', () => {
  const p = setChargeMode(plan(), 1, 'threephasic');
  assert.equal(p[1].charge_mode, 'threephasic');
  assert.equal(setMode(p, 1, 'fast')[1].charge_mode, 'threephasic');
  assert.equal('charge_mode' in setMode(p, 1, 'off')[1], false);
  assert.equal('charge_mode' in setChargeMode(p, 1, '')[1], false);
  const off = plan();
  assert.equal(setChargeMode(off, 4, 'threephasic'), off);
  assert.equal(samePlan(p, plan()), false);
});

test('hours can be set, cleared, and are refused when unusable', () => {
  const p = setHours(plan(), 1, { start: '07:00', end: 'sunset' });
  assert.deepEqual([p[1].start, p[1].end], ['07:00', 'sunset']);
  assert.equal(samePlan(p, plan()), false);
  const cleared = setHours(p, 1, null);
  assert.equal('start' in cleared[1] || 'end' in cleared[1], false);
  assert.equal(samePlan(cleared, plan()), true);
  for (const bad of [
    { start: '07:00', end: '07:00' },
    { start: 'sunset', end: 'sunset' },
    { start: '7:00', end: '21:00' },
    { start: '25:00', end: '21:00' },
    { start: '', end: '21:00' },
  ]) {
    assert.equal(setHours(p, 1, bad), p);
  }
});

test('hours belong only to modes that charge under our control', () => {
  const p = setHours(plan(), 1, { start: '22:00', end: '06:00' });
  assert.equal(setMode(p, 1, 'fast')[1].start, '22:00');
  assert.equal('start' in setMode(p, 1, 'off')[1], false);
  assert.equal('start' in setMode(p, 1, 'schedule')[1], false);
  assert.deepEqual(setMode(p, 1, 'schedule')[1], { to: 60, mode: 'schedule' });
  const off = plan();
  assert.equal(setHours(off, 4, { start: '07:00', end: '21:00' }), off);
});

test('a fast range reports the current and power it can reach', () => {
  const fast: Segment = { to: 30, mode: 'fast' };
  assert.deepEqual(fastLimit(fast, 32, 1), { amps: 32, kw: 7.36 });
  assert.deepEqual(fastLimit(fast, 16, 3), { amps: 16, kw: 11.04 });
  // The range's own current wins, but never above the charger maximum.
  assert.deepEqual(fastLimit({ ...fast, current: 10 }, 32, 1), { amps: 10, kw: 2.3 });
  assert.deepEqual(fastLimit({ ...fast, current: 32 }, 16, 1), { amps: 16, kw: 3.68 });
  // The range's charge mode decides the phases, whatever the charger is on now.
  assert.deepEqual(fastLimit({ ...fast, charge_mode: 'threephasic' }, 16, 1), { amps: 16, kw: 11.04 });
  assert.deepEqual(fastLimit({ ...fast, charge_mode: 'mixed' }, 16, 1), { amps: 16, kw: null });
  // Phases unknown: only the current. Nothing known: nothing to show.
  assert.deepEqual(fastLimit(fast, 32, null), { amps: 32, kw: null });
  assert.equal(fastLimit(fast, undefined, undefined), null);
  assert.deepEqual(fastLimit({ ...fast, current: 10 }, undefined, 1), { amps: 10, kw: 2.3 });
});

test('a grid allowance is clamped, cleared by 0, and only kept on modes that take it', () => {
  assert.equal(setGridAllowance(plan(), 1, '150')[1].grid_allowance, 150);
  assert.equal(setGridAllowance(plan(), 1, '-250.4')[1].grid_allowance, -250);
  assert.equal(setGridAllowance(plan(), 1, '5000')[1].grid_allowance, 1000);
  assert.equal(setGridAllowance(plan(), 1, '-5000')[1].grid_allowance, -1000);
  const set = setGridAllowance(plan(), 1, '150');
  assert.equal('grid_allowance' in setGridAllowance(set, 1, '0')[1], false);
  assert.equal('grid_allowance' in setGridAllowance(set, 1, '')[1], false);
  // Not a PV range: nothing to allow.
  const fast = plan();
  assert.equal(setGridAllowance(fast, 0, '150'), fast);

  assert.equal(setMode(set, 1, 'pv_only')[1].grid_allowance, 150);
  assert.equal('grid_allowance' in setMode(set, 1, 'fast')[1], false);
  // A charger that honours it in PV exclusive only.
  assert.equal(setMode(set, 1, 'pv_only', ['pv_only'])[1].grid_allowance, 150);
  const exclusive = setMode(set, 1, 'pv_only', ['pv_only']);
  assert.equal('grid_allowance' in setMode(exclusive, 1, 'pv_min', ['pv_only'])[1], false);
  assert.equal(samePlan(set, plan()), false);
});

test('a PV + minimum range reads minimum first, then PV', () => {
  assert.equal(pvMinLabel({ to: 60, mode: 'pv_min', min_current: 8 }), '8A + PV');
  // No minimum stored, or no active range known: the lowest the charger takes.
  assert.equal(pvMinLabel({ to: 60, mode: 'pv_min' }), '6A + PV');
  assert.equal(pvMinLabel(undefined), '6A + PV');
});
