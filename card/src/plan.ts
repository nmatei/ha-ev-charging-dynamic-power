// Pure plan editing operations, kept apart from the element so they can be
// tested without a browser. They mirror the rules enforced by the
// integration (plan.py): contiguous segments, strictly increasing ends, the
// last one ending at 100.

export type Mode = 'fast' | 'grid_pv' | 'pv_min' | 'pv_only' | 'off';

export interface Segment {
  to: number;
  mode: Mode;
  current?: number;
  min_current?: number;
}

export const MODES: Mode[] = ['fast', 'grid_pv', 'pv_min', 'pv_only', 'off'];
export const MAX_SEGMENTS = 10;
export const MIN_CURRENT = 6;
export const MAX_CURRENT = 32;

export const clonePlan = (plan: Segment[]): Segment[] => plan.map((s) => ({ ...s }));

export const segmentFrom = (plan: Segment[], index: number): number =>
  index > 0 ? plan[index - 1].to : 0;

export const samePlan = (a: Segment[], b: Segment[]): boolean =>
  JSON.stringify(a.map(normalise)) === JSON.stringify(b.map(normalise));

function normalise(s: Segment): Segment {
  const out: Segment = { to: s.to, mode: s.mode };
  if (s.current != null) out.current = s.current;
  if (s.min_current != null) out.min_current = s.min_current;
  return out;
}

/** Move the boundary that ends segment `index`, snapped to `step`, keeping both neighbours at least 1 % wide. */
export function moveBoundary(plan: Segment[], index: number, percent: number, step: number): Segment[] {
  if (index < 0 || index >= plan.length - 1) return plan;
  const low = segmentFrom(plan, index) + 1;
  const high = plan[index + 1].to - 1;
  let to = Math.round(percent / step) * step;
  // Snapping must not swallow a neighbour narrower than one step.
  to = Math.min(high, Math.max(low, to));
  if (to === plan[index].to) return plan;
  const next = clonePlan(plan);
  next[index].to = to;
  return next;
}

export function canSplit(plan: Segment[], index: number): boolean {
  return plan.length < MAX_SEGMENTS && plan[index].to - segmentFrom(plan, index) >= 2;
}

/** Cut segment `index` in two halves with the same settings. */
export function splitSegment(plan: Segment[], index: number, step: number): Segment[] {
  if (!canSplit(plan, index)) return plan;
  const from = segmentFrom(plan, index);
  const to = plan[index].to;
  let middle = Math.round((from + to) / 2 / step) * step;
  if (middle <= from || middle >= to) middle = Math.round((from + to) / 2);
  const next = clonePlan(plan);
  next.splice(index, 0, { ...plan[index], to: middle });
  return next;
}

/** Remove segment `index`; its range goes to the next segment (or the previous one for the last). */
export function deleteSegment(plan: Segment[], index: number): Segment[] {
  if (plan.length <= 1) return plan;
  const next = clonePlan(plan);
  next.splice(index, 1);
  next[next.length - 1].to = 100;
  return next;
}

/** Change the mode, keeping only the current setting that mode uses. */
export function setMode(plan: Segment[], index: number, mode: Mode): Segment[] {
  const next = clonePlan(plan);
  const old = next[index];
  const segment: Segment = { to: old.to, mode };
  if (mode === 'pv_min') segment.min_current = old.min_current ?? MIN_CURRENT;
  if ((mode === 'fast' || mode === 'grid_pv') && old.current != null) segment.current = old.current;
  next[index] = segment;
  return next;
}

/** Which current field a mode uses, if any. */
export function currentField(mode: Mode): 'current' | 'min_current' | null {
  if (mode === 'pv_min') return 'min_current';
  if (mode === 'fast' || mode === 'grid_pv') return 'current';
  return null;
}

/** Set (or clear, with an empty value) the current of a segment. */
export function setCurrent(plan: Segment[], index: number, raw: string): Segment[] {
  const field = currentField(plan[index].mode);
  if (!field) return plan;
  const next = clonePlan(plan);
  const value = Math.round(Number(raw));
  if (raw.trim() === '' || !Number.isFinite(value)) {
    // PV + min always needs a value; the others fall back to the maximum.
    if (field === 'min_current') next[index].min_current = MIN_CURRENT;
    else delete next[index].current;
  } else {
    next[index][field] = Math.min(MAX_CURRENT, Math.max(MIN_CURRENT, value));
  }
  return next;
}
