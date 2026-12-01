"""Constants for EV Charging Dynamic Power."""

from __future__ import annotations

DOMAIN = "ev_charging_dynamic_power"
VERSION = "0.4.0"

PLATFORMS = ["binary_sensor", "select", "sensor", "switch"]

# --- config entry keys -------------------------------------------------------
CONF_SOC_ENTITY = "soc_entity"
CONF_CHARGER_ENTITY = "charger_entity"
CONF_CHARGER_TYPE = "charger_type"
CONF_CAR_CHARGING_SWITCH = "car_charging_switch"
CONF_PLUG_ENTITY = "plug_entity"
CONF_MAX_CURRENT = "max_current"
# Optional select on the charger (e.g. V2C single / three phase) that a plan
# segment may set.
CONF_CHARGE_MODE_SELECT = "charge_mode_select"

# V2C (native regulation)
# No longer asked for: the address is found from the charger's entities.
# Still read from entries created when it was a setting.
CONF_V2C_HOST = "v2c_host"
CONF_DYNAMIC_SWITCH = "dynamic_switch"
CONF_PAUSE_SWITCH = "pause_switch"
CONF_INTENSITY_NUMBER = "intensity_number"
CONF_MIN_INTENSITY_NUMBER = "min_intensity_number"
CONF_V2C_SWAP_PV_MODES = "v2c_swap_pv_modes"
# The site's real contracted power (W). The charger keeps it in the same field
# as the PV exclusive deviation, so it has to be known to be put back.
CONF_CONTRACTED_POWER = "v2c_contracted_power"

# Calculated regulation (Shelly TOP AC / generic)
CONF_CURRENT_NUMBER = "current_number"
CONF_CHARGER_SWITCH = "charger_switch"
CONF_CHARGER_POWER_ENTITY = "charger_power_entity"
CONF_GRID_POWER_ENTITY = "grid_power_entity"
CONF_INVERT_GRID = "invert_grid"
CONF_PHASES = "phases"

CHARGER_AUTO = "auto"
CHARGER_V2C = "v2c"
CHARGER_SHELLY_TOP_AC = "shelly_top_ac"
CHARGER_GENERIC = "generic"
CHARGER_TYPES = [CHARGER_V2C, CHARGER_SHELLY_TOP_AC, CHARGER_GENERIC]

# --- charging modes ----------------------------------------------------------
MODE_FAST = "fast"
MODE_GRID_PV = "grid_pv"
MODE_PV_MIN = "pv_min"
MODE_PV_ONLY = "pv_only"
MODE_OFF = "off"
# The charger follows the schedule configured in its own app; we only hand
# control back to it. Offered for chargers that have one (V2C).
MODE_SCHEDULE = "schedule"
MODES = [MODE_FAST, MODE_GRID_PV, MODE_PV_MIN, MODE_PV_ONLY, MODE_SCHEDULE, MODE_OFF]

# A segment may be limited to part of the day. Each end of that window is a
# clock time ("07:30") or one of these.
SUNRISE = "sunrise"
SUNSET = "sunset"

# Controller statuses reported when no segment is being applied.
STATUS_DISABLED = "disabled"
STATUS_UNPLUGGED = "unplugged"
STATUS_WAITING = "waiting"  # battery level not known yet
STATUSES = [STATUS_DISABLED, STATUS_UNPLUGGED, STATUS_WAITING]

MIN_CURRENT = 6
MAX_CURRENT = 32
DEFAULT_VOLTAGE = 230
# Most a PV segment may be told to take from the grid (or, negative, to leave
# as export), in watts.
GRID_ALLOWANCE_MAX = 1000

# Battery % a level must drop below a boundary before falling back to the
# previous segment, so a value hovering on a boundary does not flip modes.
SOC_HYSTERESIS = 1.0

TICK_SECONDS = 10

# V2C local API ``DynamicPowerMode`` values. V2C's own documentation disagrees
# about 2 and 3; these follow the newer HTTP sheet and pytrydan, and 2 was
# confirmed on a Trydan with firmware 2.5.2 (charging at the minimum current
# with no solar production). The ``v2c_swap_pv_modes`` option swaps them for
# firmware that behaves the other way.
V2C_MODE_SCHEDULE = 0  # "timed power": the profiles set up in the V2C app
V2C_MODE_PV_MIN = 2
V2C_MODE_PV_ONLY = 3

# Who follows the solar surplus, for the diagnostic sensor.
REGULATED_BY_CHARGER = "charger"
REGULATED_BY_INTEGRATION = "integration"
REGULATED_BY_NONE = "none"  # fixed current, or not charging
REGULATORS = [REGULATED_BY_CHARGER, REGULATED_BY_INTEGRATION, REGULATED_BY_NONE]
# What the charger was last told to do. A fixed current is also what it gets
# while we regulate; the charger's own PV modes and schedule keep their names.
REGIME_FIXED = "fixed_current"
REGIME_PAUSED = "paused"
REGIMES = [MODE_PV_MIN, MODE_PV_ONLY, MODE_SCHEDULE, REGIME_FIXED, REGIME_PAUSED]
# The charger's own PV mode as it reports it; "other" is one we never select.
REPORTED_MODE_OTHER = "other"
REPORTED_MODES = [MODE_PV_MIN, MODE_PV_ONLY, MODE_SCHEDULE, REPORTED_MODE_OTHER]

# What the charger is running on, for the card's power badge.
SOURCE_SOLAR = "solar"
SOURCE_GRID = "grid"
# Below this the charger counts as idle, and grid import as meter noise.
CHARGING_WATTS = 50
GRID_IMPORT_WATTS = 100

SERVICE_SET_PLAN = "set_plan"
SERVICE_SELECT_PROFILE = "select_profile"
SERVICE_ADD_PROFILE = "add_profile"
SERVICE_RENAME_PROFILE = "rename_profile"
SERVICE_REMOVE_PROFILE = "remove_profile"
ATTR_PLAN = "plan"
ATTR_PROFILE = "profile"
ATTR_PROFILES = "profiles"
ATTR_NAME = "name"
ATTR_HOURS = "hours"

DEFAULT_PROFILE_NAME = "Default"
# Not a stored profile: selecting it makes the integration let go of the
# charger. Shown next to the profiles so it can be chosen, and timed, like one.
DISABLED_PROFILE_ID = "disabled"
DISABLED_PROFILE_NAME = "Disabled"
MAX_PROFILES = 8

CARD_FILENAME = "ev-charging-plan-card.js"
CARD_URL = f"/{DOMAIN}/{CARD_FILENAME}"
