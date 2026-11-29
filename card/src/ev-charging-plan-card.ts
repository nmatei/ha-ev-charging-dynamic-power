import { LitElement, html, css, nothing, type TemplateResult } from 'lit';
import { fill, strings } from './i18n';
import {
  MAX_CURRENT,
  MAX_SEGMENTS,
  MIN_CURRENT,
  MODES,
  canSplit,
  currentField,
  deleteSegment,
  moveBoundary,
  samePlan,
  segmentFrom,
  setCurrent,
  setMode,
  splitSegment,
  type Mode,
  type Segment,
} from './plan';

const DOMAIN = 'ev_charging_dynamic_power';
const CARD = 'ev-charging-plan-card';

const ICONS: Record<Mode, string> = {
  fast: 'mdi:flash',
  grid_pv: 'mdi:transmission-tower',
  pv_min: 'mdi:solar-power',
  pv_only: 'mdi:white-balance-sunny',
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

class EvChargingPlanCard extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
    _draft: { state: true },
    _selected: { state: true },
    _saving: { state: true },
    _error: { state: true },
  };

  hass?: Hass;
  private _config: CardConfig = {};
  /** Edited copy of the plan; null while showing the saved one. */
  private _draft: Segment[] | null = null;
  private _selected: number | null = null;
  private _saving = false;
  private _error = '';
  private _dragging: number | null = null;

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
  }

  getCardSize(): number {
    return this._selected === null ? 3 : 7;
  }

  private get _t() {
    return strings(this.hass?.locale?.language ?? this.hass?.language);
  }

  private get _step(): number {
    const step = Number(this._config.step);
    return Number.isFinite(step) && step >= 1 && step <= 25 ? Math.round(step) : 5;
  }

  private get _entity(): HassEntity | undefined {
    return this._config.entity ? this.hass?.states[this._config.entity] : undefined;
  }

  private get _saved(): Segment[] {
    const plan = this._entity?.attributes?.plan;
    return Array.isArray(plan) ? (plan as Segment[]) : [];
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
    if (!this.hass || !this._draft || !this._config.entity) return;
    this._saving = true;
    this._error = '';
    try {
      await this.hass.callService(
        DOMAIN,
        'set_plan',
        { plan: this._draft },
        { entity_id: this._config.entity },
      );
      // Keep showing the draft until the entity reports the new plan.
      const sent = this._draft;
      const started = Date.now();
      while (!samePlan(sent, this._saved) && Date.now() - started < 3000) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      if (this._draft === sent) this._draft = null;
    } catch (err: any) {
      this._error = err?.message ?? String(err);
    } finally {
      this._saving = false;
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
    const active = entity.attributes.active_segment as number | null;
    const state = entity.state as string;
    const stateLabel = (MODES as string[]).includes(state)
      ? t.mode[state as Mode]
      : (t.status[state] ?? state);
    const selected = this._selected !== null && this._selected < plan.length ? this._selected : null;

    return html`
      <ha-card>
        <div class="header">
          <div class="title">${title || t.card_name}</div>
          <div class="status" data-mode=${state}>
            ${(MODES as string[]).includes(state)
              ? html`<ha-icon .icon=${ICONS[state as Mode]}></ha-icon>`
              : nothing}
            <span>${stateLabel}</span>
          </div>
        </div>

        <div class="bar-wrap">
          ${hasSoc
            ? html`<div class="soc" style="left:${Math.min(100, Math.max(0, soc))}%">
                <span class="soc-label">${t.battery} ${Math.round(soc)}%</span>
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
                title="${from}% – ${segment.to}% · ${t.mode[segment.mode]}"
                aria-pressed=${selected === index}
                @click=${() => this._select(index)}
              >
                ${width >= 6 ? html`<ha-icon .icon=${ICONS[segment.mode]}></ha-icon>` : nothing}
                ${width >= 14 ? html`<span class="seg-label">${this._segmentLabel(segment)}</span>` : nothing}
              </button>`;
            })}
            ${plan.slice(0, -1).map(
              (segment, index) => html`<div
                class="handle ${this._dragging === index ? 'dragging' : ''}"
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
                <span class="handle-value">${segment.to}</span>
              </div>`,
            )}
          </div>
          <div class="axis">
            ${[0, 25, 50, 75, 100].map(
              (tick) => html`<span style="left:${tick}%">${tick}</span>`,
            )}
          </div>
        </div>

        <div class="hint">
          <span>${t.hint}</span>
          <span>${fill(t.segments, { n: plan.length, max: MAX_SEGMENTS })}</span>
        </div>

        ${selected !== null ? this._renderPanel(plan, selected) : nothing}
        ${this._error ? html`<div class="error" role="alert">${this._error}</div>` : nothing}
        ${this._dirty
          ? html`<div class="footer">
              <span class="unsaved">${t.unsaved}</span>
              <button class="btn" ?disabled=${this._saving} @click=${this._cancel}>${t.cancel}</button>
              <button class="btn primary" ?disabled=${this._saving} @click=${this._save}>
                ${this._saving ? t.saving : t.save}
              </button>
            </div>`
          : nothing}
      </ha-card>
    `;
  }

  private _segmentLabel(segment: Segment): string {
    const t = this._t;
    if (segment.mode === 'pv_min') return `${t.mode_short.pv_min} ${segment.min_current ?? MIN_CURRENT} A`;
    if (segment.current != null) return `${t.mode_short[segment.mode]} ${segment.current} A`;
    return t.mode_short[segment.mode];
  }

  private _renderPanel(plan: Segment[], index: number): TemplateResult {
    const t = this._t;
    const segment = plan[index];
    const from = segmentFrom(plan, index);
    const field = currentField(segment.mode);
    return html`
      <div class="panel">
        <div class="panel-head">
          <div class="swatch" data-mode=${segment.mode}>
            <ha-icon .icon=${ICONS[segment.mode]}></ha-icon>
          </div>
          <div class="panel-title">
            <div class="range">${from}% – ${segment.to}%</div>
            <div class="sub">${t.mode[segment.mode]}</div>
          </div>
          <button class="icon-btn" aria-label=${t.close} title=${t.close} @click=${() => (this._selected = null)}>
            <ha-icon icon="mdi:close"></ha-icon>
          </button>
        </div>

        <div class="label">${t.mode_label}</div>
        <div class="chips" role="radiogroup" aria-label=${t.mode_label}>
          ${MODES.map(
            (mode) => html`<button
              class="chip ${segment.mode === mode ? 'on' : ''}"
              data-mode=${mode}
              role="radio"
              aria-checked=${segment.mode === mode}
              @click=${() => this._edit(setMode(plan, index, mode))}
            >
              <span class="dot"></span>${t.mode[mode]}
            </button>`,
          )}
        </div>
        <div class="help">${t.mode_help[segment.mode]}</div>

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
              ${field === 'current'
                ? html`<span class="help"
                    >${fill(t.current_hint, { min: MIN_CURRENT, max: MAX_CURRENT })}</span
                  >`
                : nothing}
            </label>`
          : nothing}

        <div class="actions">
          <button class="btn" ?disabled=${!canSplit(plan, index)} @click=${this._split}>
            <ha-icon icon="mdi:arrow-split-vertical"></ha-icon>${t.split}
          </button>
          <button class="btn danger" ?disabled=${plan.length <= 1} @click=${this._delete}>
            <ha-icon icon="mdi:trash-can-outline"></ha-icon>${t.delete}
          </button>
        </div>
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
    [data-mode='off'] { --mode: var(--ev-off); --on-mode: #fff; }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px 12px;
      margin-bottom: 30px;
    }
    .title {
      flex: 1 1 8em;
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

    .bar-wrap { position: relative; padding: 0 2px; }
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
      gap: 2px;
      margin: 0;
      padding: 0 4px;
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
    .segment:focus-visible, .handle:focus-visible, .chip:focus-visible, .btn:focus-visible,
    .icon-btn:focus-visible, input:focus-visible {
      outline: 2px solid var(--primary-color, #03a9f4);
      outline-offset: 2px;
    }
    .segment ha-icon { --mdc-icon-size: 18px; }
    .seg-label {
      max-width: 100%;
      font-size: 0.75em;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .handle {
      position: absolute;
      top: -4px;
      bottom: -4px;
      width: 28px;
      margin-left: -14px;
      z-index: 2;
      display: flex;
      justify-content: center;
      cursor: ew-resize;
      touch-action: none;
    }
    .grip {
      width: 8px;
      border-radius: 4px;
      background: var(--card-background-color, #fff);
      border: 1px solid var(--secondary-text-color, #888);
      box-sizing: border-box;
    }
    .handle:hover .grip, .handle.dragging .grip {
      background: var(--primary-text-color);
    }
    .handle-value {
      position: absolute;
      top: calc(100% + 2px);
      font-size: 0.72em;
      font-weight: 600;
      color: var(--primary-text-color);
      font-variant-numeric: tabular-nums;
    }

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

    .axis {
      position: relative;
      height: 34px;
      margin-top: 18px;
      font-size: 0.72em;
      color: var(--secondary-text-color);
    }
    .axis span { position: absolute; transform: translateX(-50%); }
    .axis span:first-child { transform: none; }
    .axis span:last-child { transform: translateX(-100%); }

    .hint {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      font-size: 0.8em;
      color: var(--secondary-text-color);
    }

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
    .field { display: block; margin-top: 14px; }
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
