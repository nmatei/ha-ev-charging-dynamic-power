import { LitElement, html, css, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { fill, strings } from './i18n';
import {
  MAX_CURRENT,
  MAX_GRID_ALLOWANCE,
  MAX_SEGMENTS,
  MIN_CURRENT,
  MIN_WIDTH,
  DEFAULT_HOURS,
  MODES,
  canSplit,
  currentField,
  deleteSegment,
  fastLimit,
  hasHours,
  moveBoundary,
  pvMinLabel,
  samePlan,
  segmentFrom,
  setChargeMode,
  setCurrent,
  setHours,
  setGridAllowance,
  setMode,
  splitSegment,
  type Mode,
  type Segment,
} from './plan';

const DOMAIN = 'ev_charging_dynamic_power';
const CARD = 'ev-charging-plan-card';
const MAX_PROFILES = 8;
/** Not a stored profile: selecting it makes the integration let go of the charger. */
const DISABLED = 'disabled';
/** Choices offered when activating a profile; 0 = no time limit. */
const DURATIONS = [0, 1, 2, 3, 6, 12, 24];

const ICONS: Record<Mode, string> = {
  fast: 'mdi:flash',
  grid_pv: 'mdi:transmission-tower',
  pv_min: 'mdi:solar-power',
  pv_only: 'mdi:white-balance-sunny',
  schedule: 'mdi:calendar-clock',
  off: 'mdi:power',
};

interface CardConfig {
  type?: string;
  entity?: string;
  title?: string;
  step?: number;
}

interface HassEntity {
  state: string;
  attributes: Record<string, any>;
}

interface Hass {
  language?: string;
  locale?: { language?: string };
  states: Record<string, HassEntity>;
  callService(
    domain: string,
    service: string,
    data?: Record<string, unknown>,
    target?: Record<string, unknown>,
  ): Promise<unknown>;
}

interface Profile {
  id: string;
  name: string;
  plan: Segment[];
}

/** Which inline question, if any, is open under the profile tabs. */
type Ask = 'duration' | 'add' | 'rename' | 'delete' | null;

/**
 * Row (0 or 1) of the drag thumb under each limit. Thumbs are wider than a
 * narrow range, so limits closer than this alternate between two rows.
 * Each value is the thumb's width as a share of the narrowest bar of its
 * tier. The thumb shrinks from 33 to 28 px with the bar (`--thumb`), so
 * limits 10 % apart share a row on a bar of 280 px or more.
 */
const THUMB_CLEARANCE = 8; // battery %, on a bar wider than 420 px
const THUMB_CLEARANCE_NARROW = 10; // on a bar of 280–420 px
const THUMB_CLEARANCE_XS = 13; // on a bar under 280 px
function thumbRows(plan: Segment[], clearance: number): number[] {
  const rows: number[] = [];
  for (let i = 0; i < plan.length - 1; i++) {
    const close = i > 0 && plan[i].to - plan[i - 1].to < clearance;
    rows.push(close ? 1 - rows[i - 1] : 0);
  }
  return rows;
}

class EvChargingPlanCard extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
    _draft: { state: true },
    _selected: { state: true },
    _view: { state: true },
    _ask: { state: true },
    _name: { state: true },
    _info: { state: true },
    _allowanceInfo: { state: true },
    _busy: { state: true },
    _error: { state: true },
  };

  hass?: Hass;
  private _config: CardConfig = {};
  /** Edited copy of the viewed profile's plan; null while showing the saved one. */
  private _draft: Segment[] | null = null;
  private _selected: number | null = null;
  /** Profile shown in the editor; null follows the active one. */
  private _view: string | null = null;
  private _ask: Ask = null;
  private _name = '';
  /** Whether the explanations under the bar are open. */
  private _info = false;
  /** Whether the grid allowance explanation is open. */
  private _allowanceInfo = false;
  private _busy = false;
  private _error = '';
  private _dragging: number | null = null;
  /** Name of a profile just added, to switch to once the entity reports it. */
  private _pendingView: string | null = null;

  static getConfigElement(): HTMLElement {
    return document.createElement(`${CARD}-editor`);
  }

  static getStubConfig(hass: Hass): CardConfig {
    const entity = Object.keys(hass.states).find(
      (id) => id.startsWith('sensor.') && Array.isArray(hass.states[id].attributes?.plan),
    );
    return { entity: entity ?? '' };
  }

  setConfig(config: CardConfig): void {
    this._config = { ...config };
    this._draft = null;
    this._selected = null;
    this._view = null;
    this._ask = null;
  }

  getCardSize(): number {
    return this._selected === null ? 4 : 8;
  }

  protected willUpdate(_changed: PropertyValues): void {
    const profiles = this._profiles;
    if (this._pendingView) {
      const added = profiles.find((p) => p.name === this._pendingView);
      if (added) {
        this._view = added.id;
        this._pendingView = null;
      }
    }
    // The viewed profile was deleted (here or elsewhere): follow the active one.
    if (this._view && this._view !== DISABLED && !profiles.some((p) => p.id === this._view)) {
      this._view = null;
      this._draft = null;
    }
  }

  // --- data ------------------------------------------------------------------

  private get _lang(): string | undefined {
    return this.hass?.locale?.language ?? this.hass?.language;
  }

  private get _t() {
    return strings(this._lang);
  }

  private get _step(): number {
    const step = Number(this._config.step);
    return Number.isFinite(step) && step >= 1 && step <= 25 ? Math.round(step) : 5;
  }

  private get _entity(): HassEntity | undefined {
    return this._config.entity ? this.hass?.states[this._config.entity] : undefined;
  }

  private get _profiles(): Profile[] {
    const attrs = this._entity?.attributes;
    if (Array.isArray(attrs?.profiles) && attrs.profiles.length) return attrs.profiles as Profile[];
    // An integration version without profiles: one unnamed plan.
    return Array.isArray(attrs?.plan) ? [{ id: '', name: '', plan: attrs.plan as Segment[] }] : [];
  }

  /** Profiles plus "Disabled", which is selected and timed like one. */
  private get _tabs(): Profile[] {
    const profiles = this._profiles;
    if (profiles.length === 1 && !profiles[0].id) return profiles; // no profile support
    return [...profiles, { id: DISABLED, name: this._t.disabled, plan: [] }];
  }

  private get _viewingDisabled(): boolean {
    return this._viewed?.id === DISABLED;
  }

  private get _activeId(): string {
    return (this._entity?.attributes?.active_profile as string) ?? this._profiles[0]?.id ?? '';
  }

  private get _viewed(): Profile | undefined {
    const id = this._view ?? this._activeId;
    return this._tabs.find((p) => p.id === id) ?? this._profiles[0];
  }

  private get _viewingActive(): boolean {
    return this._viewed?.id === this._activeId;
  }

  private get _saved(): Segment[] {
    return this._viewed?.plan ?? [];
  }

  private get _plan(): Segment[] {
    return this._draft ?? this._saved;
  }

  private get _dirty(): boolean {
    return this._draft !== null && !samePlan(this._draft, this._saved);
  }

  private _edit(next: Segment[]): void {
    this._error = '';
    this._draft = samePlan(next, this._saved) ? null : next;
  }

  /** Call one of the integration's services on the card's entity. */
  private async _call(service: string, data: Record<string, unknown>): Promise<boolean> {
    if (!this.hass || !this._config.entity) return false;
    this._busy = true;
    this._error = '';
    try {
      await this.hass.callService(DOMAIN, service, data, { entity_id: this._config.entity });
      return true;
    } catch (err: any) {
      this._error = err?.message ?? String(err);
      return false;
    } finally {
      this._busy = false;
    }
  }

  // --- dragging a boundary ---------------------------------------------------

  private _percentAt(clientX: number): number {
    const bar = this.renderRoot.querySelector('.bar') as HTMLElement;
    const rect = bar.getBoundingClientRect();
    return ((clientX - rect.left) / rect.width) * 100;
  }

  private _dragStart(event: PointerEvent, index: number): void {
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this._dragging = index;
  }

  private _dragMove(event: PointerEvent): void {
    if (this._dragging === null) return;
    const next = moveBoundary(this._plan, this._dragging, this._percentAt(event.clientX), this._step);
    if (next !== this._plan) this._edit(next);
  }

  private _dragEnd(event: PointerEvent): void {
    if (this._dragging === null) return;
    (event.currentTarget as HTMLElement).releasePointerCapture?.(event.pointerId);
    this._dragging = null;
  }

  private _handleKey(event: KeyboardEvent, index: number): void {
    const delta = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!delta) return;
    event.preventDefault();
    // Arrow keys move by one step; with Shift by 1 %, for fine tuning.
    const size = event.shiftKey ? 1 : this._step;
    this._edit(moveBoundary(this._plan, index, this._plan[index].to + delta * size, size));
  }

  // --- segment actions -------------------------------------------------------

  private _select(index: number): void {
    this._selected = this._selected === index ? null : index;
  }

  private _split(): void {
    if (this._selected === null) return;
    this._edit(splitSegment(this._plan, this._selected, this._step));
  }

  private _delete(): void {
    if (this._selected === null) return;
    const next = deleteSegment(this._plan, this._selected);
    this._selected = Math.min(this._selected, next.length - 1);
    this._edit(next);
  }

  private _cancel(): void {
    this._draft = null;
    this._error = '';
    if (this._selected !== null && this._selected >= this._saved.length) this._selected = null;
  }

  private async _save(): Promise<void> {
    const sent = this._draft;
    const profile = this._viewed;
    if (!sent || !profile) return;
    const data: Record<string, unknown> = { plan: sent };
    if (profile.id) data.profile = profile.id;
    if (!(await this._call('set_plan', data))) return;
    // Keep showing the draft until the entity reports the new plan.
    const started = Date.now();
    while (!samePlan(sent, this._saved) && Date.now() - started < 3000) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (this._draft === sent) this._draft = null;
  }

  // --- profile actions -------------------------------------------------------

  private _viewProfile(id: string): void {
    if (this._dirty) return; // tabs are disabled meanwhile; this is a backstop
    this._view = id === this._activeId ? null : id;
    this._draft = null;
    this._selected = null;
    this._ask = null;
    this._error = '';
  }

  private _open(ask: Ask): void {
    this._error = '';
    this._ask = this._ask === ask ? null : ask;
    this._name = ask === 'rename' ? (this._viewed?.name ?? '') : '';
  }

  private async _activate(hours: number): Promise<void> {
    const profile = this._viewed;
    if (!profile) return;
    const data: Record<string, unknown> = { profile: profile.id };
    if (hours > 0) data.hours = hours;
    if (await this._call('select_profile', data)) {
      this._ask = null;
      this._view = null;
    }
  }

  private async _keepActive(): Promise<void> {
    await this._call('select_profile', { profile: this._activeId });
  }

  private async _submitName(event: Event): Promise<void> {
    event.preventDefault();
    const name = this._name.trim();
    if (!name) return;
    if (this._ask === 'add') {
      if (await this._call('add_profile', { name })) {
        this._pendingView = name.replace(/\s+/g, ' ');
        this._selected = null;
        this._ask = null;
      }
    } else if (this._ask === 'rename' && this._viewed) {
      if (await this._call('rename_profile', { profile: this._viewed.id, name })) this._ask = null;
    }
  }

  private async _removeProfile(): Promise<void> {
    if (!this._viewed) return;
    if (await this._call('remove_profile', { profile: this._viewed.id })) {
      this._ask = null;
      this._view = null;
      this._selected = null;
    }
  }

  // --- rendering -------------------------------------------------------------

  protected render(): TemplateResult {
    const t = this._t;
    if (!this._config.entity) return this._message(t.no_entity);
    const entity = this._entity;
    if (!entity) return this._message(fill(t.not_found, { entity: this._config.entity }));
    if (!Array.isArray(entity.attributes?.plan) || !entity.attributes.plan.length) {
      return this._message(fill(t.wrong_entity, { entity: this._config.entity }));
    }

    const plan = this._plan;
    const soc = Number(entity.attributes.battery_level);
    const hasSoc = entity.attributes.battery_level != null && Number.isFinite(soc);
    const title =
      this._config.title ??
      String(entity.attributes.friendly_name ?? '').replace(/\s*(Charging mode|Mod de încărcare)$/i, '');
    const active = this._viewingActive ? (entity.attributes.active_segment as number | null) : null;
    const state = entity.state as string;
    const outsideHours = state === 'off' && entity.attributes.outside_hours === true;
    const nextStart = entity.attributes.next_start as string | null | undefined;
    const stateLabel = outsideHours
      ? nextStart
        ? fill(t.scheduled_at, { time: nextStart })
        : t.outside_hours
      : state === 'pv_min'
        ? // The plan being followed, which is not the profile on screen when another tab is open.
          pvMinLabel((entity.attributes.plan as Segment[])[entity.attributes.active_segment as number])
        : (MODES as string[]).includes(state)
          ? t.mode[state as Mode]
          : (t.status[state] ?? state);
    const selected = this._selected !== null && this._selected < plan.length ? this._selected : null;
    const power = this._chargerPower();
    const sourceLabel =
      { solar: t.from_solar, grid: t.from_grid }[entity.attributes.power_source as string] ?? '';

    return html`
      <ha-card>
        <div class="header">
          <div class="title">${title || t.card_name}</div>
          ${power
            ? html`<div
                class="power"
                data-source=${entity.attributes.power_source ?? 'none'}
                title="${t.charger_power}${sourceLabel ? ` · ${sourceLabel}` : ''}"
                aria-label="${t.charger_power}: ${power}${sourceLabel ? `, ${sourceLabel}` : ''}"
              >
                <ha-icon icon="mdi:ev-station"></ha-icon>${power}
              </div>`
            : nothing}
          <div class="status" data-mode=${state} title=${state === 'pv_min' ? t.mode.pv_min : ''}>
            ${outsideHours
              ? html`<ha-icon icon="mdi:clock-outline"></ha-icon>`
              : (MODES as string[]).includes(state)
                ? html`<ha-icon .icon=${ICONS[state as Mode]}></ha-icon>`
                : nothing}
            <span>${stateLabel}</span>
          </div>
        </div>

        ${this._renderProfiles()}
        ${this._viewingDisabled
          ? html`<div class="disabled-note">
              <ha-icon icon="mdi:hand-back-right-off-outline"></ha-icon>
              <span>${t.disabled_help}</span>
            </div>
            ${this._renderTools(null)}`
          : this._renderBar(plan, selected, active, hasSoc, soc, entity.attributes.battery_stale === true)}
        ${this._error ? html`<div class="error" role="alert">${this._error}</div>` : nothing}
        ${this._dirty
          ? html`<div class="footer">
              <span class="unsaved">${t.unsaved}</span>
              <button class="btn" ?disabled=${this._busy} @click=${this._cancel}>${t.cancel}</button>
              <button class="btn primary" ?disabled=${this._busy} @click=${this._save}>
                ${this._busy ? t.saving : t.save}
              </button>
            </div>`
          : nothing}
      </ha-card>
    `;
  }

  private _renderBar(
    plan: Segment[],
    selected: number | null,
    active: number | null,
    hasSoc: boolean,
    soc: number,
    stale: boolean,
  ): TemplateResult {
    const t = this._t;
    const rows = thumbRows(plan, THUMB_CLEARANCE);
    const narrowRows = thumbRows(plan, THUMB_CLEARANCE_NARROW);
    const xsRows = thumbRows(plan, THUMB_CLEARANCE_XS);
    return html`
        <div class="bar-wrap">
          ${hasSoc
            ? html`<div class="soc ${stale ? 'stale' : ''}" style="left:${Math.min(100, Math.max(0, soc))}%">
                <span class="soc-label" title=${stale ? t.battery_stale : ''}
                  >${t.battery} ${Math.round(soc)}%</span
                >
              </div>`
            : nothing}
          <div class="bar">
            ${plan.map((segment, index) => {
              const from = segmentFrom(plan, index);
              const width = segment.to - from;
              return html`<button
                class="segment ${selected === index ? 'selected' : ''} ${!this._draft && active === index
                  ? 'active'
                  : ''}"
                data-mode=${segment.mode}
                style="left:${from}%;width:${width}%"
                title="${from}% – ${segment.to}% · ${t.mode[segment.mode]}${this._fastLabel(segment)
                  ? ` · max ${this._fastLabel(segment)}`
                  : ''}${segment.grid_allowance
                  ? ` · ${segment.grid_allowance > 0 ? '+' : '−'}${Math.abs(segment.grid_allowance)}W`
                  : ''}${segment.start && segment.end
                  ? ` · ${this._hoursLabel(segment)}`
                  : ''}"
                aria-pressed=${selected === index}
                @click=${() => this._select(index)}
              >
                ${segment.start && segment.end ? html`<span class="clock" aria-hidden="true"></span>` : nothing}
                <ha-icon .icon=${ICONS[segment.mode]}></ha-icon>
                ${(['wide', 'compact', 'tiny'] as const).map(
                  (size) => html`<span class="seg-label ${size}">
                    ${this._segmentLabel(segment, size).map((line) => html`<span>${line}</span>`)}
                  </span>`,
                )}
              </button>`;
            })}
            ${plan.slice(0, -1).map(
              (segment, index) => html`<div
                class="handle ${this._dragging === index ? 'dragging' : ''} ${rows[index] ? 'low' : ''} ${narrowRows[index]
                  ? 'low-n'
                  : ''} ${xsRows[index] ? 'low-xs' : ''}"
                style="left:${segment.to}%"
                role="slider"
                tabindex="0"
                aria-label=${fill(t.boundary, { a: index + 1, b: index + 2 })}
                aria-valuemin=${segmentFrom(plan, index) + 1}
                aria-valuemax=${plan[index + 1].to - 1}
                aria-valuenow=${segment.to}
                aria-valuetext="${segment.to}%"
                @pointerdown=${(e: PointerEvent) => this._dragStart(e, index)}
                @pointermove=${this._dragMove}
                @pointerup=${this._dragEnd}
                @pointercancel=${this._dragEnd}
                @keydown=${(e: KeyboardEvent) => this._handleKey(e, index)}
              >
                <span class="grip"></span>
                <span class="thumb">${segment.to}</span>
              </div>`,
            )}
          </div>
          <div class="axis ${rows.includes(1) ? 'two-rows' : ''} ${narrowRows.includes(1) ? 'two-rows-n' : ''} ${xsRows.includes(1)
            ? 'two-rows-xs'
            : ''}">
            ${[0, 25, 50, 75, 100].map(
              (tick) => html`<span style="left:${tick}%">${tick}</span>`,
            )}
          </div>
        </div>

        ${this._renderTools(plan)}
        ${selected !== null ? this._renderPanel(plan, selected) : nothing}
    `;
  }

  /**
   * Row under the bar: the profile buttons, and an "i" that explains the bar
   * and those buttons. `plan` is null when no bar is shown (Disabled).
   */
  private _renderTools(plan: Segment[] | null): TemplateResult {
    const t = this._t;
    const profiles = this._profiles;
    const dirty = this._dirty;
    // An integration version without profiles reports a single unnamed plan.
    const hasProfiles = Boolean(this._viewed) && !(profiles.length === 1 && !profiles[0].id);
    const onDisabled = this._viewingDisabled;
    const tool = (icon: string, text: string) => html`<li><ha-icon .icon=${icon}></ha-icon><span>${text}</span></li>`;
    return html`
      <div class="tools">
        <span class="tool-group">
          ${hasProfiles
            ? html`<button
                  class="icon-btn small"
                  aria-label=${t.rename_profile}
                  title=${t.rename_profile}
                  ?disabled=${onDisabled}
                  @click=${() => this._open('rename')}
                >
                  <ha-icon icon="mdi:pencil-outline"></ha-icon>
                </button>
                <button
                  class="icon-btn small"
                  aria-label=${t.delete_profile}
                  title=${t.delete_profile}
                  ?disabled=${onDisabled || profiles.length <= 1}
                  @click=${() => this._open('delete')}
                >
                  <ha-icon icon="mdi:trash-can-outline"></ha-icon>
                </button>
                <button
                  class="icon-btn small"
                  aria-label=${t.add_profile}
                  title=${dirty ? t.save_first : t.add_profile}
                  ?disabled=${dirty || profiles.length >= MAX_PROFILES}
                  @click=${() => this._open('add')}
                >
                  <ha-icon icon="mdi:plus"></ha-icon>
                </button>`
            : nothing}
        </span>
        <button
          class="icon-btn small info-btn"
          aria-label=${t.info}
          title=${t.info}
          aria-expanded=${this._info}
          @click=${() => (this._info = !this._info)}
        >
          <ha-icon icon="mdi:information-outline"></ha-icon>
        </button>
      </div>
      ${this._info
        ? html`<div class="info">
            ${plan
              ? html`<p>${t.info_drag}</p>
                  <p>${fill(t.info_ranges, { n: plan.length, max: MAX_SEGMENTS, min: MIN_WIDTH })}</p>`
              : nothing}
            ${hasProfiles
              ? html`<ul>
                  ${tool('mdi:pencil-outline', t.info_rename)} ${tool('mdi:trash-can-outline', t.info_delete)}
                  ${tool('mdi:plus', fill(t.info_add, { max: MAX_PROFILES }))}
                </ul>`
              : nothing}
          </div>`
        : nothing}
    `;
  }

  private _renderProfiles(): TemplateResult | typeof nothing {
    const t = this._t;
    const profiles = this._profiles;
    const tabs = this._tabs;
    const viewed = this._viewed;
    // An integration version without profiles reports a single unnamed plan.
    if (!viewed || (profiles.length === 1 && !profiles[0].id)) return nothing;
    const attrs = this._entity!.attributes;
    const dirty = this._dirty;
    const revertTo = tabs.find((p) => p.id === attrs.revert_to);
    const onDisabled = viewed.id === DISABLED;

    return html`
      <div class="profiles">
        <div class="tabs" role="tablist" aria-label=${t.profiles}>
          ${tabs.map((profile) => {
            const isActive = profile.id === this._activeId;
            return html`<button
              class="tab ${profile.id === viewed.id ? 'viewed' : ''} ${profile.id === DISABLED ? 'off' : ''}"
              role="tab"
              aria-selected=${profile.id === viewed.id}
              ?disabled=${dirty && profile.id !== viewed.id}
              title=${dirty && profile.id !== viewed.id ? t.save_first : profile.name}
              @click=${() => this._viewProfile(profile.id)}
            >
              ${isActive
                ? html`<span class="live" role="img" aria-label=${t.profile_active} title=${t.profile_active}></span>`
                : nothing}
              <span class="tab-name">${profile.name}</span>
            </button>`;
          })}
        </div>

        ${revertTo && attrs.revert_at
          ? html`<div class="notice">
              <ha-icon icon="mdi:timer-outline"></ha-icon>
              <span
                >${fill(t.until, { time: this._formatTime(attrs.revert_at), name: revertTo.name })}</span
              >
              <button class="btn slim" ?disabled=${this._busy} @click=${this._keepActive}>${t.keep}</button>
            </div>`
          : nothing}
        ${!this._viewingActive && this._ask !== 'duration'
          ? html`<div class="notice">
              <span>${onDisabled ? '' : fill(t.editing_inactive, { name: viewed.name })}</span>
              <button
                class="btn slim primary"
                ?disabled=${dirty}
                title=${dirty ? t.save_first : ''}
                @click=${() => this._open('duration')}
              >
                ${onDisabled ? t.disable : t.activate}
              </button>
            </div>`
          : nothing}
        ${this._renderAsk(viewed)}
      </div>
    `;
  }

  private _renderAsk(viewed: Profile): TemplateResult | typeof nothing {
    const t = this._t;
    const close = html`<button class="btn slim" @click=${() => (this._ask = null)}>${t.cancel}</button>`;
    if (this._ask === 'duration') {
      // No time limit and backing out share the first row, Cancel always at
      // its right. The hours sit below as clock faces: the ring is coloured
      // from 12 o'clock as far as the hour hand travels in that time.
      return html`<div class="ask">
        <div class="ask-text">
          ${viewed.id === DISABLED ? t.disable_for : fill(t.activate_for, { name: viewed.name })}
        </div>
        <div class="row">
          <button class="btn slim primary" ?disabled=${this._busy} @click=${() => this._activate(0)}>
            <ha-icon icon="mdi:infinity"></ha-icon>${t.forever}
          </button>
          <button class="btn slim end" @click=${() => (this._ask = null)}>${t.cancel}</button>
        </div>
        <div class="chips hours">
          ${DURATIONS.filter((hours) => hours > 0).map(
            (hours) => html`<button
              class="hour ${hours > 12 ? 'twice' : ''}"
              style="--turn:${Math.min(hours, 12) / 12}turn"
              ?disabled=${this._busy}
              @click=${() => this._activate(hours)}
            >
              ${fill(t.n_hours, { n: hours })}
            </button>`,
          )}
        </div>
      </div>`;
    }
    if (this._ask === 'add' || this._ask === 'rename') {
      const label = this._ask === 'add' ? t.add_profile : t.rename_profile;
      return html`<form class="ask" @submit=${this._submitName}>
        <label class="ask-text" for="profile-name">${label}</label>
        <div class="row">
          <input
            id="profile-name"
            class="text"
            type="text"
            maxlength="40"
            placeholder=${t.profile_name}
            .value=${this._name}
            @input=${(e: Event) => (this._name = (e.target as HTMLInputElement).value)}
          />
          <button class="btn slim primary" type="submit" ?disabled=${this._busy || !this._name.trim()}>
            ${this._ask === 'add' ? t.add : t.rename}
          </button>
          ${close}
        </div>
      </form>`;
    }
    if (this._ask === 'delete') {
      return html`<div class="ask">
        <div class="ask-text">${fill(t.confirm_delete, { name: viewed.name })}</div>
        <div class="row">
          <button class="btn slim danger" ?disabled=${this._busy} @click=${this._removeProfile}>
            ${t.delete_profile}
          </button>
          ${close}
        </div>
      </div>`;
    }
    return nothing;
  }

  protected updated(changed: PropertyValues): void {
    // Put the cursor in the name field when it opens.
    if (changed.has('_ask') && (this._ask === 'add' || this._ask === 'rename')) {
      (this.renderRoot.querySelector('#profile-name') as HTMLInputElement | null)?.focus();
    }
  }

  private _formatTime(iso: string): string {
    const when = new Date(iso);
    if (Number.isNaN(when.getTime())) return iso;
    const sameDay = when.toDateString() === new Date().toDateString();
    return when.toLocaleString(this._lang, {
      ...(sameDay ? {} : { weekday: 'short' }),
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  /** Live charger power as "1.2 kW", or null when there is nothing to show. */
  private _chargerPower(): string | null {
    const id = this._entity?.attributes?.charger_power_entity as string | undefined;
    const state = id ? this.hass?.states[id] : undefined;
    if (!state) return null;
    const value = Number(state.state);
    if (state.state === '' || !Number.isFinite(value)) return null;
    const kw = state.attributes?.unit_of_measurement === 'W' ? value / 1000 : value;
    return `${kw.toLocaleString(this._lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kW`;
  }

  /**
   * What a fast range can reach, as "7.4kW" ("7kW" when `rounded`), or in amps
   * when the number of phases is not known. Null for other modes, or when the
   * integration does not report the charger maximum.
   */
  private _fastLabel(segment: Segment, rounded = false): string | null {
    if (segment.mode !== 'fast') return null;
    const attrs = this._entity?.attributes;
    const limit = fastLimit(segment, attrs?.max_current, attrs?.phases);
    if (!limit) return null;
    if (limit.kw == null) return `${limit.amps}A`;
    return `${limit.kw.toLocaleString(this._lang, { maximumFractionDigits: rounded ? 0 : 1 })}kW`;
  }

  /**
   * Text inside a range, one entry per line, in three sizes; CSS shows the
   * largest that fits the range's actual width:
   * "wide" has room ("PV +" / "min 6A"), "compact" uses one short word
   * ("PV" / "6A", "Grid" / "10A"), and "tiny" keeps only what fits in a
   * 5 % range: "PV" / "6A", or just the current.
   */
  private _segmentLabel(segment: Segment, size: 'wide' | 'compact' | 'tiny'): string[] {
    const t = this._t;
    if (segment.mode === 'pv_min') {
      const amps = `${segment.min_current ?? MIN_CURRENT}A`;
      return size === 'wide' ? ['PV +', `min ${amps}`] : ['PV', amps];
    }
    const fast = this._fastLabel(segment, size === 'tiny');
    if (fast) {
      if (size === 'tiny') return [fast];
      return size === 'wide' ? [t.mode_short.fast, `max ${fast}`] : [t.mode_tiny.fast, fast];
    }
    const current = segment.current != null ? [`${segment.current}A`] : [];
    if (size === 'tiny') return current;
    return [size === 'wide' ? t.mode_short[segment.mode] : t.mode_tiny[segment.mode], ...current];
  }

  /** Modes in which the charger honours a range's grid allowance. */
  private get _allowanceModes(): string[] {
    return (this._entity?.attributes?.grid_allowance_modes as string[] | undefined) ?? [];
  }

  private _renderPanel(plan: Segment[], index: number): TemplateResult {
    const t = this._t;
    const segment = plan[index];
    const from = segmentFrom(plan, index);
    const field = currentField(segment.mode);
    const chargeModes = (this._entity?.attributes?.charge_mode_options as string[] | undefined) ?? [];
    const showChargeMode = chargeModes.length > 0 && segment.mode !== 'off';
    // Also shown for a saved value the charger cannot honour, so it can be cleared.
    const showAllowance =
      this._allowanceModes.includes(segment.mode) || segment.grid_allowance != null;
    // Keep showing a saved value the charger no longer lists, so it is not lost silently.
    const options =
      segment.charge_mode && !chargeModes.includes(segment.charge_mode)
        ? [...chargeModes, segment.charge_mode]
        : chargeModes;
    return html`
      <div class="panel">
        <div class="panel-head">
          <div class="swatch" data-mode=${segment.mode}>
            <ha-icon .icon=${ICONS[segment.mode]}></ha-icon>
          </div>
          <div class="panel-title">
            <div class="range">${from}% – ${segment.to}%</div>
            <div class="sub">
              ${t.mode[segment.mode]}${segment.start && segment.end ? ` · ${this._hoursLabel(segment)}` : ''}
            </div>
          </div>
          <button class="icon-btn" aria-label=${t.close} title=${t.close} @click=${() => (this._selected = null)}>
            <ha-icon icon="mdi:close"></ha-icon>
          </button>
        </div>

        <div class="label">${t.mode_label}</div>
        <div class="chips" role="radiogroup" aria-label=${t.mode_label}>
          ${this._offeredModes(segment.mode).map(
            (mode) => html`<button
              class="chip ${segment.mode === mode ? 'on' : ''}"
              data-mode=${mode}
              role="radio"
              aria-checked=${segment.mode === mode}
              @click=${() => this._edit(setMode(plan, index, mode, this._allowanceModes))}
            >
              <span class="dot"></span>${t.mode[mode]}
            </button>`,
          )}
        </div>
        <div class="help">${t.mode_help[segment.mode]}</div>

        ${showChargeMode || field || showAllowance
          ? html`<div class="fields">
              ${showChargeMode
                ? html`<label class="field">
                    <span class="label">${t.charge_mode}</span>
                    <select
                      @change=${(e: Event) =>
                        this._edit(setChargeMode(plan, index, (e.target as HTMLSelectElement).value))}
                    >
                      <option value="" ?selected=${!segment.charge_mode}>${t.charge_mode_keep}</option>
                      ${options.map(
                        (option) => html`<option value=${option} ?selected=${segment.charge_mode === option}>
                          ${t.charge_mode_option[option] ?? option}
                        </option>`,
                      )}
                    </select>
                  </label>`
                : nothing}
              ${field
                ? html`<label class="field">
                    <span class="label">${field === 'min_current' ? t.min_current : t.current}</span>
                    <input
                      type="number"
                      inputmode="numeric"
                      min=${MIN_CURRENT}
                      max=${MAX_CURRENT}
                      step="1"
                      placeholder=${field === 'current' ? t.current_placeholder : ''}
                      .value=${segment[field] != null ? String(segment[field]) : ''}
                      @change=${(e: Event) =>
                        this._edit(setCurrent(plan, index, (e.target as HTMLInputElement).value))}
                    />
                  </label>`
                : nothing}
              ${showAllowance
                ? html`<label class="field">
                    <span class="label"
                      >${t.grid_allowance}<button
                        type="button"
                        class="hint-btn"
                        aria-label=${t.info}
                        title=${t.info}
                        aria-expanded=${this._allowanceInfo}
                        @click=${(e: Event) => {
                          // Inside a label: keep the tap from focusing the input.
                          e.preventDefault();
                          this._allowanceInfo = !this._allowanceInfo;
                        }}
                      >
                        <ha-icon icon="mdi:information-outline"></ha-icon></button
                    ></span>
                    <input
                      type="number"
                      inputmode="numeric"
                      min=${-MAX_GRID_ALLOWANCE}
                      max=${MAX_GRID_ALLOWANCE}
                      step="10"
                      placeholder="0"
                      .value=${segment.grid_allowance ? String(segment.grid_allowance) : ''}
                      @change=${(e: Event) =>
                        this._edit(setGridAllowance(plan, index, (e.target as HTMLInputElement).value))}
                    />
                  </label>`
                : nothing}
            </div>`
          : nothing}
        ${field === 'current'
          ? html`<span class="help">${fill(t.current_hint, { min: MIN_CURRENT, max: MAX_CURRENT })}</span>`
          : nothing}
        ${showAllowance && this._allowanceInfo
          ? html`<span class="help">${fill(t.grid_allowance_hint, { max: MAX_GRID_ALLOWANCE })}</span>`
          : nothing}

        ${hasHours(segment.mode) ? this._renderHours(plan, index) : nothing}

        <div class="actions">
          <button class="btn" ?disabled=${!canSplit(plan, index)} @click=${this._split}>
            <ha-icon icon="mdi:arrow-split-vertical"></ha-icon>${t.split}
          </button>
          <button class="btn danger" ?disabled=${plan.length <= 1} @click=${this._delete}>
            <ha-icon icon="mdi:trash-can-outline"></ha-icon>${t.delete}
          </button>
          <button class="btn close" @click=${() => (this._selected = null)}>
            <ha-icon icon="mdi:close"></ha-icon>${t.close}
          </button>
        </div>
      </div>
    `;
  }

  /** Modes to offer: the charger's own schedule only where the charger has one. */
  private _offeredModes(current: Mode): Mode[] {
    const supported = this._entity?.attributes?.supports_schedule === true;
    return MODES.filter((mode) => mode !== 'schedule' || supported || current === 'schedule');
  }

  /** "07:00 – sunset", in words the user reads. */
  private _hoursLabel(segment: Segment): string {
    const t = this._t;
    const word = (value?: string) => (value === 'sunrise' ? t.sunrise : value === 'sunset' ? t.sunset : value);
    return `${word(segment.start)} – ${word(segment.end)}`;
  }

  private _renderHours(plan: Segment[], index: number): TemplateResult {
    const t = this._t;
    const segment = plan[index];
    // "all" day, the "sun" preset (sunrise to sunset, one tap), or "custom" hours.
    const choice = !(segment.start && segment.end)
      ? 'all'
      : segment.start === 'sunrise' && segment.end === 'sunset'
        ? 'sun'
        : 'custom';
    const custom = choice === 'custom';
    const hours = { start: segment.start ?? DEFAULT_HOURS.start, end: segment.end ?? DEFAULT_HOURS.end };
    const change = (patch: Partial<typeof hours>) => {
      const next = setHours(plan, index, { ...hours, ...patch });
      // An unusable choice (start equal to stop) is not applied; re-render so
      // the control goes back to showing what is actually set.
      if (next === plan) this.requestUpdate();
      else this._edit(next);
    };
    const choose = (picked: string) => {
      if (picked === 'all') return this._edit(setHours(plan, index, null));
      if (picked === 'sun') return this._edit(setHours(plan, index, { start: 'sunrise', end: 'sunset' }));
      // Coming from the preset, "only between" starts from clock times, so
      // the two choices stay distinct.
      this._edit(setHours(plan, index, choice === 'sun' ? DEFAULT_HOURS : hours));
    };
    const moment = (which: 'start' | 'end', label: string) => {
      const value = hours[which];
      const kind = value === 'sunrise' || value === 'sunset' ? value : 'time';
      return html`<label class="field">
        <span class="label">${label}</span>
        <span class="moment">
          <select
            aria-label=${label}
            @change=${(e: Event) => {
              const picked = (e.target as HTMLSelectElement).value;
              change({ [which]: picked === 'time' ? DEFAULT_HOURS[which] : picked });
            }}
          >
            <option value="time" ?selected=${kind === 'time'}>${t.at_time}</option>
            <option value="sunrise" ?selected=${kind === 'sunrise'}>${t.sunrise}</option>
            <option value="sunset" ?selected=${kind === 'sunset'}>${t.sunset}</option>
          </select>
          ${kind === 'time'
            ? html`<input
                type="time"
                aria-label=${label}
                .value=${value}
                @change=${(e: Event) => {
                  const picked = (e.target as HTMLInputElement).value.slice(0, 5);
                  if (picked) change({ [which]: picked });
                }}
              />`
            : nothing}
        </span>
      </label>`;
    };
    return html`
      <div class="fields">
        <label class="field">
          <span class="label">${t.hours}</span>
          <select @change=${(e: Event) => choose((e.target as HTMLSelectElement).value)}>
            <option value="all" ?selected=${choice === 'all'}>${t.hours_all}</option>
            <option value="sun" ?selected=${choice === 'sun'}>${t.hours_sun}</option>
            <option value="custom" ?selected=${custom}>${t.hours_custom}</option>
          </select>
        </label>
        ${custom ? html`${moment('start', t.hours_from)}${moment('end', t.hours_to)}` : nothing}
      </div>
    `;
  }

  private _message(text: string): TemplateResult {
    return html`<ha-card><div class="message">${text}</div></ha-card>`;
  }

  static styles = css`
    :host {
      --ev-fast: #e5484d;
      --ev-grid-pv: #3b82f6;
      --ev-pv-min: #43a047;
      --ev-pv-only: #f5b83d;
      --ev-schedule: #0d9488;
      --ev-off: #8b93a1;
      display: block;
    }
    ha-card {
      padding: 16px;
      overflow: hidden;
    }
    [data-mode='fast'] { --mode: var(--ev-fast); --on-mode: #fff; }
    [data-mode='grid_pv'] { --mode: var(--ev-grid-pv); --on-mode: #fff; }
    [data-mode='pv_min'] { --mode: var(--ev-pv-min); --on-mode: #fff; }
    [data-mode='pv_only'] { --mode: var(--ev-pv-only); --on-mode: #2b2100; }
    [data-mode='schedule'] { --mode: var(--ev-schedule); --on-mode: #fff; }
    [data-mode='off'] { --mode: var(--ev-off); --on-mode: #fff; }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px 12px;
      margin-bottom: 12px;
    }
    .title {
      flex: 1 1 3em;
      min-width: 0;
      font-size: 1.15em;
      font-weight: 500;
      color: var(--primary-text-color);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .status {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex: none;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.85em;
      font-weight: 500;
      color: var(--primary-text-color);
      background: color-mix(in srgb, var(--mode, var(--ev-off)) 22%, transparent);
      border: 1px solid color-mix(in srgb, var(--mode, var(--ev-off)) 60%, transparent);
    }
    .status ha-icon { --mdc-icon-size: 16px; }

    /* Top margin leaves room for the battery label above the bar. */
    .bar-wrap {
      position: relative;
      padding: 0 2px;
      margin-top: 30px;
      container: bar / inline-size;
    }
    .bar {
      position: relative;
      height: 56px;
      border-radius: 12px;
      background: var(--divider-color, #444);
      touch-action: pan-y;
    }
    .segment {
      position: absolute;
      top: 0;
      bottom: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1px;
      margin: 0;
      padding: 0 2px;
      border: 0;
      box-sizing: border-box;
      font: inherit;
      color: var(--on-mode);
      background: var(--mode);
      cursor: pointer;
      overflow: hidden;
      transition: filter 0.15s;
    }
    .segment:first-of-type { border-radius: 12px 0 0 12px; }
    .segment:last-of-type { border-radius: 0 12px 12px 0; }
    .segment:only-of-type { border-radius: 12px; }
    .segment:hover { filter: brightness(1.08); }
    .segment.selected { box-shadow: inset 0 0 0 3px var(--primary-text-color); z-index: 1; }
    .segment.active::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 4px;
      background: var(--on-mode);
      opacity: 0.85;
    }
    .segment:focus-visible, .chip:focus-visible, .btn:focus-visible,
    .icon-btn:focus-visible, .hint-btn:focus-visible, input:focus-visible {
      outline: 2px solid var(--primary-color, #03a9f4);
      outline-offset: 2px;
    }
    /* What a range shows depends on its real width, not on its share of the
       bar: the same 20 % is roomy on a desktop and tight on a phone. */
    .segment { container-type: inline-size; }
    .segment ha-icon { --mdc-icon-size: 18px; display: none; }
    .seg-label {
      display: none;
      flex-direction: column;
      align-items: center;
      max-width: 100%;
      font-size: 0.75em;
      font-weight: 600;
      line-height: 1.15;
      white-space: nowrap;
    }
    @container (min-width: 18px) {
      .segment ha-icon { display: block; }
      .seg-label.tiny { display: flex; }
    }
    @container (min-width: 34px) {
      .seg-label.tiny { display: none; }
      .seg-label.compact { display: flex; }
    }
    @container (min-width: 72px) {
      .seg-label.compact { display: none; }
      .seg-label.wide { display: flex; }
    }

    /* A limit: a thin line across the bar, which lets taps through to the
       ranges on either side, and a thumb under the bar to drag it by. */
    .handle {
      position: absolute;
      top: -4px;
      bottom: -4px;
      width: 0;
      z-index: 2;
      pointer-events: none;
    }
    .grip {
      position: absolute;
      top: 0;
      bottom: 0;
      left: -3px;
      width: 6px;
      border-radius: 3px;
      background: var(--card-background-color, #fff);
      border: 1px solid var(--secondary-text-color, #888);
      box-sizing: border-box;
    }
    .thumb {
      position: absolute;
      top: calc(100% + 2px);
      /* Just under 10 % of the bar, so limits 10 % apart fit side by side. */
      --thumb: clamp(28px, 10cqi - 2px, 33px);
      left: calc(var(--thumb) / -2);
      width: var(--thumb);
      height: 26px;
      display: grid;
      place-items: center;
      box-sizing: border-box;
      border-radius: 13px;
      border: 1px solid var(--secondary-text-color, #888);
      font-size: 0.8em;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      color: var(--primary-text-color);
      background: var(--card-background-color, #fff);
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
      cursor: ew-resize;
      touch-action: none;
      pointer-events: auto;
      user-select: none;
      -webkit-user-select: none;
    }
    /* Limits close together put every other thumb on a second row. */
    .handle.low .thumb { top: calc(100% + 30px); }
    .handle.low .grip { bottom: -30px; }
    .thumb:hover, .handle.dragging .thumb, .handle:focus-visible .thumb {
      color: var(--card-background-color, #fff);
      background: var(--primary-text-color);
    }
    .handle:focus-visible { outline: none; }
    .handle:focus-visible .thumb {
      outline: 2px solid var(--primary-color, #03a9f4);
      outline-offset: 2px;
    }
    .handle.dragging .grip { background: var(--primary-text-color); }

    /* Battery marker: a label pointing at the bar, with a notch under it,
       so it never runs across the text inside a segment. */
    .soc {
      position: absolute;
      top: 0;
      height: 56px;
      width: 0;
      z-index: 3;
      pointer-events: none;
    }
    .soc::before, .soc::after {
      content: '';
      position: absolute;
      left: -6px;
      border: 6px solid transparent;
    }
    .soc::before { top: -5px; border-top-color: var(--primary-text-color); border-bottom: 0; }
    .soc::after { bottom: -5px; border-bottom-color: var(--primary-text-color); border-top: 0; }
    .soc-label {
      position: absolute;
      bottom: calc(100% + 5px);
      left: 0;
      transform: translateX(-50%);
      padding: 1px 6px;
      border-radius: 6px;
      font-size: 0.72em;
      font-weight: 600;
      white-space: nowrap;
      color: var(--card-background-color, #fff);
      background: var(--primary-text-color);
    }

    /* Last known level, the car's sensor being unavailable: greyed out. */
    .soc.stale::before { border-top-color: var(--ev-off); }
    .soc.stale::after { border-bottom-color: var(--ev-off); }
    .soc.stale .soc-label { pointer-events: auto; color: #fff; background: var(--ev-off); }

    .axis {
      position: relative;
      height: 28px;
      margin-top: 36px;
      font-size: 0.72em;
      color: var(--secondary-text-color);
    }
    .axis.two-rows { margin-top: 64px; }
    /* On a phone-width bar the same thumbs are closer together, so more of
       them need the second row. */
    @container bar (max-width: 420px) {
      .handle.low .thumb { top: calc(100% + 2px); }
      .handle.low .grip { bottom: 0; }
      .handle.low-n .thumb { top: calc(100% + 30px); }
      .handle.low-n .grip { bottom: -30px; }
      .axis.two-rows { margin-top: 36px; }
      .axis.two-rows-n { margin-top: 64px; }
    }
    @container bar (max-width: 279px) {
      .handle.low-n .thumb { top: calc(100% + 2px); }
      .handle.low-n .grip { bottom: 0; }
      .handle.low-xs .thumb { top: calc(100% + 30px); }
      .handle.low-xs .grip { bottom: -30px; }
      .axis.two-rows-n { margin-top: 36px; }
      .axis.two-rows-xs { margin-top: 64px; }
    }
    .axis span { position: absolute; transform: translateX(-50%); }
    .axis span:first-child { transform: none; }
    .axis span:last-child { transform: translateX(-100%); }

    .tools { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .tool-group { display: inline-flex; gap: 2px; margin-left: -6px; }
    .info-btn { margin-right: -6px; }
    .disabled-note + .tools { margin-top: 8px; }
    .info-btn[aria-expanded='true'] { color: var(--primary-color); }
    .info {
      margin-top: 6px;
      padding: 10px 12px;
      border-radius: 10px;
      font-size: 0.85em;
      line-height: 1.4;
      color: var(--secondary-text-color);
      background: var(--secondary-background-color, rgba(127, 127, 127, 0.12));
    }
    .info p { margin: 0 0 8px; }
    .info ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 4px; }
    .info li { display: flex; align-items: center; gap: 8px; }
    .info ha-icon { --mdc-icon-size: 18px; flex: none; }

    .panel {
      margin-top: 14px;
      padding: 14px;
      border: 1px solid var(--divider-color, #444);
      border-radius: 12px;
    }
    .panel-head { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; }
    .swatch {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      flex: none;
      border-radius: 10px;
      color: var(--on-mode);
      background: var(--mode);
    }
    .panel-title { flex: 1; min-width: 0; }
    .range { font-size: 1.1em; font-weight: 600; color: var(--primary-text-color); }
    .sub { font-size: 0.85em; color: var(--secondary-text-color); }
    .label {
      display: block;
      margin-bottom: 6px;
      font-size: 0.72em;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--secondary-text-color);
    }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 12px;
      border-radius: 10px;
      border: 2px solid var(--divider-color, #444);
      font: inherit;
      font-size: 0.85em;
      font-weight: 500;
      color: var(--primary-text-color);
      background: transparent;
      cursor: pointer;
    }
    .chip .dot { width: 10px; height: 10px; border-radius: 3px; background: var(--mode); }
    .chip.on {
      border-color: var(--mode);
      background: color-mix(in srgb, var(--mode) 22%, transparent);
    }
    .help { display: block; margin-top: 8px; font-size: 0.82em; color: var(--secondary-text-color); }
    .hint-btn {
      /* Padding for the tap target, taken back by the margin so the label keeps its height. */
      margin: -8px -6px -8px 0;
      padding: 8px 6px;
      border: 0;
      background: none;
      color: inherit;
      cursor: pointer;
      vertical-align: middle;
      line-height: 0;
    }
    .hint-btn ha-icon { --mdc-icon-size: 16px; }
    .hint-btn[aria-expanded='true'] { color: var(--primary-color); }
    .fields { display: flex; flex-wrap: wrap; gap: 14px 20px; margin-top: 14px; }
    .field { display: block; }
    input, select {
      box-sizing: border-box;
      height: 40px;
    }
    select {
      min-width: 150px;
      padding: 0 10px;
      border-radius: 8px;
      border: 1px solid var(--divider-color, #444);
      font: inherit;
      font-weight: 500;
      color: var(--primary-text-color);
      background: var(--secondary-background-color, transparent);
    }
    input {
      width: 110px;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--divider-color, #444);
      font: inherit;
      font-size: 1.05em;
      font-weight: 600;
      color: var(--primary-text-color);
      background: var(--secondary-background-color, transparent);
    }
    .actions { display: flex; gap: 8px; margin-top: 16px; flex-wrap: wrap; }
    .actions .btn { flex: 1; justify-content: center; }
    /* Stays at the right, also when the row wraps on a phone. */
    .actions .btn.close { flex: none; margin-left: auto; }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 9px 14px;
      border-radius: 10px;
      border: 1px solid var(--divider-color, #444);
      font: inherit;
      font-weight: 500;
      color: var(--primary-text-color);
      background: var(--secondary-background-color, transparent);
      cursor: pointer;
      white-space: nowrap;
    }
    .btn ha-icon { --mdc-icon-size: 18px; }
    .btn.danger { color: var(--error-color, #db4437); }
    .btn.primary {
      border-color: var(--primary-color, #03a9f4);
      color: var(--text-primary-color, #fff);
      background: var(--primary-color, #03a9f4);
    }
    .btn:disabled { opacity: 0.45; cursor: default; }
    .icon-btn {
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      flex: none;
      border: 0;
      border-radius: 50%;
      color: var(--primary-text-color);
      background: var(--secondary-background-color, transparent);
      cursor: pointer;
    }
    .footer { display: flex; align-items: center; gap: 8px; margin-top: 14px; flex-wrap: wrap; }
    .unsaved { flex: 1; font-size: 0.85em; color: var(--secondary-text-color); }
    .error { margin-top: 12px; font-size: 0.9em; color: var(--error-color, #db4437); }
    .message { color: var(--secondary-text-color); }

    /* Live charger power, top right of the range panel. */
    .power {
      display: inline-flex;
      min-height: 26px;
      box-sizing: border-box;
      align-items: center;
      gap: 4px;
      flex: none;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.9em;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      color: var(--primary-text-color);
      background: var(--secondary-background-color, transparent);
      border: 1px solid var(--divider-color, #444);
    }
    .power ha-icon { --mdc-icon-size: 16px; }
    /* While charging, the colour says where the energy comes from. The same
       theme colours Home Assistant uses for a full battery and an active state. */
    .power[data-source='solar'] { --source: var(--state-sensor-battery-high-color, #43a047); }
    .power[data-source='grid'] { --source: var(--state-active-color, #f5b83d); }
    .power[data-source='solar'], .power[data-source='grid'] {
      color: var(--source);
      border-color: color-mix(in srgb, var(--source) 60%, transparent);
    }

    /* A range limited to hours of the day carries a small clock mark. */
    .clock {
      position: absolute;
      top: 4px;
      right: 5px;
      width: 9px;
      height: 9px;
      box-sizing: border-box;
      border: 1.5px solid var(--on-mode);
      border-radius: 50%;
      opacity: 0.9;
    }
    .clock::after {
      content: '';
      position: absolute;
      left: 2.5px;
      top: 0.5px;
      width: 2px;
      height: 3px;
      border-left: 1.5px solid var(--on-mode);
      border-bottom: 1.5px solid var(--on-mode);
      box-sizing: border-box;
    }
    .moment { display: inline-flex; gap: 6px; flex-wrap: wrap; }
    .moment select { min-width: 0; }
    input[type='time'] { width: auto; font-size: 1em; font-weight: 500; }
    .disabled-note {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      margin-top: 14px;
      padding: 14px;
      border: 1px dashed var(--divider-color, #444);
      border-radius: 12px;
      font-size: 0.92em;
      color: var(--secondary-text-color);
    }
    .disabled-note ha-icon { flex: none; --mdc-icon-size: 22px; }
    .tab.off .live { background: var(--ev-off); }

    /* Profiles */
    .tabs { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .tab {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      max-width: 100%;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid var(--divider-color, #444);
      font: inherit;
      font-size: 0.88em;
      font-weight: 500;
      color: var(--secondary-text-color);
      background: transparent;
      cursor: pointer;
    }
    .tab.viewed {
      color: var(--primary-text-color);
      border-color: var(--primary-color, #03a9f4);
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 16%, transparent);
    }
    .tab:disabled { opacity: 0.45; cursor: default; }
    .tab:focus-visible, select:focus-visible {
      outline: 2px solid var(--primary-color, #03a9f4);
      outline-offset: 2px;
    }
    .tab-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .live { width: 8px; height: 8px; flex: none; border-radius: 50%; background: var(--ev-pv-min); }
    .icon-btn.small { width: 32px; height: 32px; background: transparent; }
    .icon-btn.small ha-icon { --mdc-icon-size: 18px; }
    .icon-btn:disabled { opacity: 0.35; cursor: default; }
    .notice, .ask {
      margin-top: 10px;
      padding: 8px 12px;
      border-radius: 10px;
      font-size: 0.88em;
      color: var(--primary-text-color);
      background: var(--secondary-background-color, transparent);
    }
    .notice { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
    .notice > span { flex: 1 1 12em; }
    .notice ha-icon { --mdc-icon-size: 18px; flex: none; }
    .ask-text { display: block; margin-bottom: 8px; font-weight: 500; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .btn.slim { padding: 6px 12px; font-size: 0.95em; }
    .btn.end { margin-left: auto; }
    /* One row also on a phone: the faces shrink before they wrap. */
    .chips.hours { margin-top: 10px; gap: 6px 10px; flex-wrap: nowrap; padding: 4px; }
    .hour {
      --fill: var(--secondary-background-color, #2a2a2a);
      flex: 0 1 46px;
      min-width: 0;
      aspect-ratio: 1;
      padding: 0;
      border: 3px solid transparent;
      border-radius: 50%;
      font: inherit;
      font-size: 0.85em;
      font-weight: 600;
      white-space: nowrap;
      color: var(--primary-text-color);
      /* The ring is the border: grey all round, the elapsed part on top. */
      background:
        linear-gradient(var(--fill), var(--fill)) padding-box,
        conic-gradient(var(--primary-color, #03a9f4) var(--turn), var(--divider-color, #444) 0) border-box;
      cursor: pointer;
    }
    /* More than once round the clock: a second ring outside the first. */
    .hour.twice {
      box-shadow: 0 0 0 2px var(--fill), 0 0 0 4px var(--primary-color, #03a9f4);
    }
    .hour:disabled { opacity: 0.45; cursor: default; }
    .hour:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 5px; }
    .chip.plain { padding: 6px 12px; }
    .chip:disabled { opacity: 0.45; cursor: default; }
    input.text { flex: 1 1 10em; width: auto; min-width: 0; font-weight: 500; font-size: 1em; }
  `;
}

// --- visual editor -----------------------------------------------------------

class EvChargingPlanCardEditor extends LitElement {
  static properties = { hass: { attribute: false }, _config: { state: true } };

  hass?: Hass;
  private _config: CardConfig = {};

  setConfig(config: CardConfig): void {
    this._config = config;
  }

  protected render(): TemplateResult {
    const t = strings(this.hass?.locale?.language ?? this.hass?.language);
    const labels: Record<string, string> = {
      entity: t.editor_entity,
      title: t.editor_title,
      step: t.editor_step,
    };
    const schema = [
      {
        name: 'entity',
        required: true,
        selector: { entity: { filter: { integration: DOMAIN, domain: 'sensor' } } },
      },
      { name: 'title', selector: { text: {} } },
      { name: 'step', selector: { number: { min: 1, max: 25, step: 1, mode: 'box' } } },
    ];
    return html`<ha-form
      .hass=${this.hass}
      .data=${this._config}
      .schema=${schema}
      .computeLabel=${(field: { name: string }) => labels[field.name] ?? field.name}
      @value-changed=${this._changed}
    ></ha-form>`;
  }

  private _changed(event: CustomEvent): void {
    event.stopPropagation();
    this.dispatchEvent(
      new CustomEvent('config-changed', {
        detail: { config: event.detail.value },
        bubbles: true,
        composed: true,
      }),
    );
  }
}

if (!customElements.get(CARD)) customElements.define(CARD, EvChargingPlanCard);
if (!customElements.get(`${CARD}-editor`)) {
  customElements.define(`${CARD}-editor`, EvChargingPlanCardEditor);
}

const en = strings('en');
const cards = ((window as any).customCards ??= []) as Array<Record<string, unknown>>;
if (!cards.some((card) => card.type === CARD)) {
  cards.push({
    type: CARD,
    name: en.card_name,
    description: en.card_description,
    preview: false,
    documentationURL: 'https://github.com/nmatei/ha-ev-charging-dynamic-power',
  });
}
