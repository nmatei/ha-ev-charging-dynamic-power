import type { Mode } from './plan';

interface Strings {
  mode: Record<Mode, string>;
  mode_short: Record<Mode, string>;
  /** One short word, for ranges too narrow for mode_short. */
  mode_tiny: Record<Mode, string>;
  mode_help: Record<Mode, string>;
  status: Record<string, string>;
  info: string;
  info_drag: string;
  info_ranges: string;
  info_rename: string;
  info_delete: string;
  info_add: string;
  battery: string;
  mode_label: string;
  min_current: string;
  grid_allowance: string;
  grid_allowance_hint: string;
  current: string;
  current_placeholder: string;
  current_hint: string;
  split: string;
  delete: string;
  save: string;
  cancel: string;
  saving: string;
  unsaved: string;
  close: string;
  boundary: string;
  no_entity: string;
  not_found: string;
  wrong_entity: string;
  editor_entity: string;
  editor_title: string;
  editor_step: string;
  card_name: string;
  card_description: string;
  charge_mode: string;
  charge_mode_keep: string;
  charge_mode_option: Record<string, string>;
  charger_power: string;
  from_solar: string;
  from_grid: string;
  profiles: string;
  profile_active: string;
  add_profile: string;
  rename_profile: string;
  delete_profile: string;
  profile_name: string;
  add: string;
  rename: string;
  confirm_delete: string;
  activate: string;
  activate_for: string;
  forever: string;
  n_hours: string;
  until: string;
  keep: string;
  save_first: string;
  editing_inactive: string;
  hours: string;
  hours_all: string;
  hours_custom: string;
  hours_from: string;
  hours_to: string;
  hours_help: string;
  at_time: string;
  sunrise: string;
  sunset: string;
  outside_hours: string;
  scheduled_at: string;
  hours_sun: string;
  disabled: string;
  disabled_help: string;
  disable: string;
  disable_for: string;
}

const en: Strings = {
  mode: {
    fast: 'Fast charge',
    grid_pv: 'Grid + PV',
    pv_min: 'PV + min power',
    pv_only: 'PV exclusive',
    schedule: 'Charger schedule',
    off: 'No charging',
  },
  mode_short: {
    fast: 'Fast',
    grid_pv: 'Grid + PV',
    pv_min: 'PV + min',
    pv_only: 'PV only',
    schedule: 'Schedule',
    off: 'Off',
  },
  mode_tiny: { fast: 'Fast', grid_pv: 'Grid', pv_min: 'PV', pv_only: 'PV', schedule: 'Sched', off: 'Off' },
  mode_help: {
    fast: 'Charges at full power, from the grid if needed.',
    grid_pv: 'Charges at a fixed current, combining grid and solar.',
    pv_min: 'Uses the solar surplus; when it is not enough, charges at the minimum current below.',
    pv_only: 'Charges only from the solar surplus. Without surplus it does not charge.',
    schedule: 'The charger follows the schedule set up in its own app. Nothing else is changed on it.',
    off: 'The car does not charge in this battery range.',
  },
  status: { disabled: 'Disabled', unplugged: 'Unplugged', waiting: 'Waiting for data' },
  info: 'How it works',
  info_drag: 'Drag the numbered handles under the bar to move a limit. Tap a range to change how the car charges in it.',
  info_ranges:
    '{n} of {max} ranges in use, each at least {min} % wide. Tap a range, then “Split” to add one or “Delete range” to remove it.',
  info_rename: 'Rename this profile.',
  info_delete: 'Delete this profile.',
  info_add: 'Add a profile, up to {max}.',
  battery: 'Battery',
  mode_label: 'Mode',
  min_current: 'Minimum current (A)',
  grid_allowance: 'Allowed from grid (W)',
  grid_allowance_hint:
    'Between -{max} and {max} W. Positive: may take this much from the grid, so the last amp of solar is used instead of exported. Negative: always leaves this much as export. Empty = 0.',
  current: 'Current (A)',
  current_placeholder: 'max',
  current_hint: 'Between {min} and {max} A. Empty = the charger maximum.',
  split: 'Split',
  delete: 'Delete range',
  save: 'Save',
  cancel: 'Cancel',
  saving: 'Saving…',
  unsaved: 'Unsaved changes',
  close: 'Close',
  boundary: 'Limit between ranges {a} and {b}',
  no_entity: 'Pick the "Charging mode" sensor of an EV Charging Dynamic Power instance.',
  not_found: 'Entity not found: {entity}',
  wrong_entity: '{entity} has no charging plan. Pick the "Charging mode" sensor.',
  editor_entity: 'Charging mode sensor',
  editor_title: 'Title (optional)',
  editor_step: 'Drag step (%)',
  card_name: 'EV Charging Plan',
  card_description: 'Choose how the car charges in each battery range.',
  charge_mode: 'Charge mode',
  charge_mode_keep: 'Leave as is',
  charge_mode_option: { monophasic: 'Single-phase', threephasic: 'Three-phase', mixed: 'Mixed' },
  charger_power: 'Charger power now',
  from_solar: 'from solar',
  from_grid: 'partly or fully from the grid',
  profiles: 'Profiles',
  profile_active: 'active',
  add_profile: 'New profile',
  rename_profile: 'Rename profile',
  delete_profile: 'Delete profile',
  profile_name: 'Profile name',
  add: 'Add',
  rename: 'Rename',
  confirm_delete: 'Delete the profile “{name}”?',
  activate: 'Activate',
  activate_for: 'Activate “{name}” for:',
  forever: 'Until I change it',
  n_hours: '{n} h',
  until: 'Active until {time}, then back to “{name}”.',
  keep: 'Keep it active',
  save_first: 'Save or cancel your changes first',
  editing_inactive: 'You are editing “{name}”, which is not the active profile.',
  hours: 'Active hours',
  hours_all: 'All day',
  hours_custom: 'Only between',
  hours_from: 'Start',
  hours_to: 'Stop',
  hours_help: 'Outside these hours the car does not charge in this range.',
  at_time: 'At a time',
  sunrise: 'Sunrise',
  sunset: 'Sunset',
  outside_hours: 'Outside active hours',
  scheduled_at: 'Scheduled at {time}',
  hours_sun: 'Sunrise – Sunset',
  disabled: 'Disabled',
  disabled_help:
    'The charger is left alone and its settings are put back as they were before. Set it up by hand or in its own app; nothing here will change it.',
  disable: 'Disable',
  disable_for: 'Leave the charger alone for:',
};

const ro: Strings = {
  mode: {
    fast: 'Încărcare rapidă',
    grid_pv: 'Rețea + PV',
    pv_min: 'PV + putere min',
    pv_only: 'PV exclusiv',
    schedule: 'Programul stației',
    off: 'Fără încărcare',
  },
  mode_short: {
    fast: 'Rapid',
    grid_pv: 'Rețea + PV',
    pv_min: 'PV + min',
    pv_only: 'Doar PV',
    schedule: 'Program',
    off: 'Oprit',
  },
  mode_tiny: { fast: 'Rapid', grid_pv: 'Rețea', pv_min: 'PV', pv_only: 'PV', schedule: 'Prog', off: 'Oprit' },
  mode_help: {
    fast: 'Încarcă la putere maximă, din rețea dacă e nevoie.',
    grid_pv: 'Încarcă la un curent fix, combinând rețeaua cu panourile.',
    pv_min: 'Folosește surplusul solar; când nu ajunge, încarcă la curentul minim de mai jos.',
    pv_only: 'Încarcă doar din surplusul solar. Fără surplus nu încarcă.',
    schedule: 'Stația urmează programul setat în aplicația ei. Nimic altceva nu se schimbă pe ea.',
    off: 'Mașina nu se încarcă în acest interval al bateriei.',
  },
  status: { disabled: 'Dezactivat', unplugged: 'Neconectată', waiting: 'Se așteaptă date' },
  info: 'Cum funcționează',
  info_drag: 'Trage mânerele cu numere de sub bară ca să muți o limită. Atinge un interval ca să schimbi cum se încarcă mașina în el.',
  info_ranges:
    '{n} din {max} intervale folosite, fiecare de cel puțin {min} %. Atinge un interval, apoi „Împarte” ca să adaugi unul sau „Șterge intervalul” ca să-l elimini.',
  info_rename: 'Redenumește acest profil.',
  info_delete: 'Șterge acest profil.',
  info_add: 'Adaugă un profil, cel mult {max}.',
  battery: 'Baterie',
  mode_label: 'Mod',
  min_current: 'Curent minim (A)',
  grid_allowance: 'Permis din rețea (W)',
  grid_allowance_hint:
    'Între -{max} și {max} W. Pozitiv: poate lua atât din rețea, ca ultimul amper produs de panouri să fie folosit, nu injectat. Negativ: lasă mereu atât la export. Gol = 0.',
  current: 'Curent (A)',
  current_placeholder: 'max',
  current_hint: 'Între {min} și {max} A. Gol = maximul stației.',
  split: 'Împarte',
  delete: 'Șterge intervalul',
  save: 'Salvează',
  cancel: 'Anulează',
  saving: 'Se salvează…',
  unsaved: 'Modificări nesalvate',
  close: 'Închide',
  boundary: 'Limita dintre intervalele {a} și {b}',
  no_entity: 'Alege senzorul „Mod de încărcare” al unei instanțe EV Charging Dynamic Power.',
  not_found: 'Entitatea nu există: {entity}',
  wrong_entity: '{entity} nu are plan de încărcare. Alege senzorul „Mod de încărcare”.',
  editor_entity: 'Senzorul „Mod de încărcare”',
  editor_title: 'Titlu (opțional)',
  editor_step: 'Pas la tragere (%)',
  card_name: 'Plan de încărcare EV',
  card_description: 'Alege cum se încarcă mașina în fiecare interval al bateriei.',
  charge_mode: 'Mod de încărcare',
  charge_mode_keep: 'Nu schimba',
  charge_mode_option: { monophasic: 'Monofazat', threephasic: 'Trifazat', mixed: 'Mixt' },
  charger_power: 'Puterea stației acum',
  from_solar: 'din solar',
  from_grid: 'parțial sau total din rețea',
  profiles: 'Profile',
  profile_active: 'activ',
  add_profile: 'Profil nou',
  rename_profile: 'Redenumește profilul',
  delete_profile: 'Șterge profilul',
  profile_name: 'Numele profilului',
  add: 'Adaugă',
  rename: 'Redenumește',
  confirm_delete: 'Ștergi profilul „{name}”?',
  activate: 'Activează',
  activate_for: 'Activează „{name}” pentru:',
  forever: 'Până îl schimb eu',
  n_hours: '{n} h',
  until: 'Activ până la {time}, apoi revine la „{name}”.',
  keep: 'Păstrează-l activ',
  save_first: 'Salvează sau anulează modificările mai întâi',
  editing_inactive: 'Editezi „{name}”, care nu este profilul activ.',
  hours: 'Ore active',
  hours_all: 'Toată ziua',
  hours_custom: 'Doar între',
  hours_from: 'Start',
  hours_to: 'Stop',
  hours_help: 'În afara acestor ore mașina nu se încarcă în acest interval.',
  at_time: 'La o oră',
  sunrise: 'Răsărit',
  sunset: 'Apus',
  outside_hours: 'În afara orelor active',
  scheduled_at: 'Programat la {time}',
  hours_sun: 'Răsărit – Apus',
  disabled: 'Dezactivat',
  disabled_help:
    'Stația e lăsată în pace, iar setările ei sunt puse înapoi cum erau înainte. O configurezi manual sau din aplicația ei; nimic de aici nu o mai schimbă.',
  disable: 'Dezactivează',
  disable_for: 'Lasă stația în pace pentru:',
};

const LANGUAGES: Record<string, Strings> = { en, ro };

export function strings(language: string | undefined): Strings {
  return LANGUAGES[(language || 'en').split('-')[0]] ?? en;
}

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));
}
