// Pure plan editing operations, kept apart from the element so they can be
// tested without a browser. They mirror the rules enforced by the
// integration (plan.py): contiguous segments, strictly increasing ends, the
// last one ending at 100.

export type Mode = 'fast' | 'grid_pv' | 'pv_min' | 'pv_only' | 'schedule' | 'off';

export interface Segment {
  to: number;
  mode: Mode;
  current?: number;
  min_current?: number;
  /** Option of the charger's charge-mode select (e.g. single / three phase). */
  charge_mode?: string;
  /**
   * Hours of the day the mode applies in; outside them the car does not
   * charge. Both set or both absent. "HH:MM", "sunrise" or "sunset".
   */
  start?: string;
  end?: string;
  /**
   * PV modes: watts the regulation may take from the grid; negative keeps
   * that much as export. Absent means 0.
   */
  grid_allowance?: number;
}

export const MODES: Mode[] = ['fast', 'grid_pv', 'pv_min', 'pv_only', 'schedule', 'off'];

/** Modes that charge under our control, and so can be limited to hours of the day. */
export const hasHours = (mode: Mode): boolean => mode !== 'off' && mode !== 'schedule';
export const MAX_SEGMENTS = 10;
/** Narrowest range the card lets you make, in battery %: anything smaller is too small to tap. */
export const MIN_WIDTH = 5;
export const MIN_CURRENT = 6;
export const MAX_CURRENT = 32;

/** Most a PV range may be allowed from the grid (or, negative, told to export), in watts. */
export const MAX_GRID_ALLOWANCE = 1000;
/** Modes that follow the solar surplus, the only ones a grid allowance means something in. */
const PV_MODES: Mode[] = ['pv_min', 'pv_only'];

export const VOLTAGE = 230;
/**
 * A PV + minimum range in a few characters, "6A + PV": the minimum it always
 * charges at first, then the solar surplus on top.
 */
export const pvMinLabel = (segment?: Segment): string =>
  `${segment?.min_current ?? MIN_CURRENT}A + PV`;

/** Charge-mode options that fix the number of phases; "mixed" leaves it to the charger. */
const CHARGE_MODE_PHASES: Record<string, number> = { monophasic: 1, threephasic: 3 };

/**
 * What a fast range charges at: the range's own current, or the charger's
 * maximum. `kw` is null when the number of phases is not known, and the whole
 * result is null when neither current is.
 */
export function fastLimit(
  segment: Segment,
  maxCurrent: number | null | undefined,
  phases: number | null | undefined,
): { amps: number; kw: number | null } | null {
  const max = maxCurrent || null;
  const amps = segment.current != null ? Math.min(segment.current, max ?? segment.current) : max;
  if (amps == null) return null;
  const count = segment.charge_mode ? CHARGE_MODE_PHASES[segment.charge_mode] : phases;
  return { amps, kw: count ? (amps * VOLTAGE * count) / 1000 : null };
}

export const clonePlan = (plan: Segment[]): Segment[] => plan.map((s) => ({ ...s }));

export const segmentFrom = (plan: Segment[], index: number): number =>
  index > 0 ? plan[index - 1].to : 0;

export const samePlan = (a: Segment[], b: Segment[]): boolean =>
  JSON.stringify(a.map(normalise)) === JSON.stringify(b.map(normalise));

function normalise(s: Segment): Segment {
  const out: Segment = { to: s.to, mode: s.mode };
  if (s.current != null) out.current = s.current;
  if (s.min_current != null) out.min_current = s.min_current;
  if (s.charge_mode) out.charge_mode = s.charge_mode;
  if (s.start && s.end) {
    out.start = s.start;
    out.end = s.end;
  }
  if (s.grid_allowance) out.grid_allowance = s.grid_allowance;
  return out;
}

/**
 * Move the boundary that ends segment `index`, snapped to `step`, keeping both
 * neighbours at least MIN_WIDTH wide. A neighbour that is already narrower
 * (a plan saved before the limit existed) gets widened by the first move.
 */
export function moveBoundary(plan: Segment[], index: number, percent: number, step: number): Segment[] {
  if (index < 0 || index >= plan.length - 1) return plan;
  const low = segmentFrom(plan, index) + MIN_WIDTH;
  const high = plan[index + 1].to - MIN_WIDTH;
  if (low > high) return plan; // the two neighbours together are under 2 x MIN_WIDTH
  let to = Math.round(percent / step) * step;
  to = Math.min(high, Math.max(low, to));
  if (to === plan[index].to) return plan;
  const next = clonePlan(plan);
  next[index].to = to;
  return next;
}

export function canSplit(plan: Segment[], index: number): boolean {
  return plan.length < MAX_SEGMENTS && plan[index].to - segmentFrom(plan, index) >= 2 * MIN_WIDTH;
}

/** Cut segment `index` in two parts with the same settings, each at least MIN_WIDTH wide. */
export function splitSegment(plan: Segment[], index: number, step: number): Segment[] {
  if (!canSplit(plan, index)) return plan;
  const from = segmentFrom(plan, index);
  const to = plan[index].to;
  let middle = Math.round((from + to) / 2 / step) * step;
  middle = Math.min(to - MIN_WIDTH, Math.max(from + MIN_WIDTH, middle));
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

/**
 * Change the mode, keeping only the settings that mode uses. `allowanceModes`
 * are the modes the charger honours a grid allowance in (all PV modes when
 * not given).
 */
export function setMode(
  plan: Segment[],
  index: number,
  mode: Mode,
  allowanceModes: readonly string[] = PV_MODES,
): Segment[] {
  const next = clonePlan(plan);
  const old = next[index];
  const segment: Segment = { to: old.to, mode };
  if (mode === 'pv_min') segment.min_current = old.min_current ?? MIN_CURRENT;
  if ((mode === 'fast' || mode === 'grid_pv') && old.current != null) segment.current = old.current;
  // "No charging" only pauses the charger, so a charge mode means nothing there.
  if (mode !== 'off' && old.charge_mode) segment.charge_mode = old.charge_mode;
  // Neither "no charging" nor the charger's own schedule has hours of ours.
  if (hasHours(mode) && old.start && old.end) {
    segment.start = old.start;
    segment.end = old.end;
  }
  if (old.grid_allowance && PV_MODES.includes(mode) && allowanceModes.includes(mode)) {
    segment.grid_allowance = old.grid_allowance;
  }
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

/** Set (or clear, with an empty value or 0) what a PV segment may take from the grid, in watts. */
export function setGridAllowance(plan: Segment[], index: number, raw: string): Segment[] {
  if (!PV_MODES.includes(plan[index].mode)) return plan;
  const next = clonePlan(plan);
  const value = Math.round(Number(raw));
  if (raw.trim() === '' || !Number.isFinite(value) || value === 0) delete next[index].grid_allowance;
  else next[index].grid_allowance = Math.min(MAX_GRID_ALLOWANCE, Math.max(-MAX_GRID_ALLOWANCE, value));
  return next;
}

/** Set the charger charge mode of a segment; an empty value leaves the charger as it is. */
export function setChargeMode(plan: Segment[], index: number, value: string): Segment[] {
  if (plan[index].mode === 'off') return plan;
  const next = clonePlan(plan);
  if (value) next[index].charge_mode = value;
  else delete next[index].charge_mode;
  return next;
}

/** Hours given to a range when "only between" is first chosen. */
export const DEFAULT_HOURS = { start: '07:00', end: '21:00' };

const MOMENT = /^(([01]\d|2[0-3]):[0-5]\d|sunrise|sunset)$/;

/**
 * Limit a segment to hours of the day, or pass null for all day. Returns the
 * same plan when the hours are not usable (malformed, or start equal to end).
 */
export function setHours(
  plan: Segment[],
  index: number,
  hours: { start: string; end: string } | null,
): Segment[] {
  if (!hasHours(plan[index].mode)) return plan;
  const next = clonePlan(plan);
  if (!hours) {
    delete next[index].start;
    delete next[index].end;
    return next;
  }
  if (!MOMENT.test(hours.start) || !MOMENT.test(hours.end) || hours.start === hours.end) return plan;
  next[index].start = hours.start;
  next[index].end = hours.end;
  return next;
}
