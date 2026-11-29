"""Find the entities we need from the one or two the user picked.

Matching is done on the entity registry (integration, unique id suffix,
translation key, device class) rather than on entity ids, because entity ids
follow user-chosen device names. Entity-id patterns are only a last resort.
Everything found here is a suggestion the user can correct in the form.
"""

from __future__ import annotations

from collections.abc import Iterable
import re
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er

from .const import (
    CHARGER_GENERIC,
    CHARGER_SHELLY_TOP_AC,
    CHARGER_V2C,
    CONF_CAR_CHARGING_SWITCH,
    CONF_CHARGE_MODE_SELECT,
    CONF_CHARGER_ENTITY,
    CONF_CHARGER_TYPE,
    CONF_CHARGER_POWER_ENTITY,
    CONF_CHARGER_SWITCH,
    CONF_CURRENT_NUMBER,
    CONF_DYNAMIC_SWITCH,
    CONF_GRID_POWER_ENTITY,
    CONF_INTENSITY_NUMBER,
    CONF_MIN_INTENSITY_NUMBER,
    CONF_PAUSE_SWITCH,
    CONF_PLUG_ENTITY,
)

V2C_PLATFORMS = ("v2c", "v2c_trydan")
# An IPv4 address or a host name; rules out "unknown" / "unavailable".
_HOST_RE = re.compile(r"\d{1,3}(\.\d{1,3}){3}|[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+")


def _siblings(hass: HomeAssistant, entity_id: str | None) -> list[er.RegistryEntry]:
    """Enabled entities on the same device (or config entry) as entity_id."""
    if not entity_id:
        return []
    registry = er.async_get(hass)
    source = registry.async_get(entity_id)
    if source is None:
        return []
    found: dict[str, er.RegistryEntry] = {}
    if source.device_id:
        for entry in er.async_entries_for_device(registry, source.device_id):
            found[entry.entity_id] = entry
    elif source.config_entry_id:
        for entry in er.async_entries_for_config_entry(
            registry, source.config_entry_id
        ):
            found[entry.entity_id] = entry
    return [e for e in found.values() if not e.disabled_by]


def _find(
    pool: Iterable[er.RegistryEntry],
    domain: str,
    *,
    translation_keys: tuple[str, ...] = (),
    uid_suffixes: tuple[str, ...] = (),
    id_suffixes: tuple[str, ...] = (),
    device_class: str | None = None,
) -> str | None:
    """First entity of ``domain`` matching, trying the strictest rule first."""
    candidates = [e for e in pool if e.domain == domain]
    for entry in candidates:
        key = entry.translation_key or ""
        # Shelly appends "_with_channel_name" when the component has a name.
        if any(key == k or key == f"{k}_with_channel_name" for k in translation_keys):
            return entry.entity_id
    for suffix in uid_suffixes:
        for entry in candidates:
            if (entry.unique_id or "").lower().endswith(suffix.lower()):
                return entry.entity_id
    if device_class:
        for entry in candidates:
            if (entry.device_class or entry.original_device_class) == device_class:
                return entry.entity_id
    for suffix in id_suffixes:
        for entry in candidates:
            if entry.entity_id.endswith(suffix):
                return entry.entity_id
    return None


def discover_car(hass: HomeAssistant, soc_entity: str) -> dict[str, Any]:
    """Charging switch and plug sensor living next to the battery sensor."""
    pool = _siblings(hass, soc_entity)
    found: dict[str, Any] = {}

    # MG (mg_saic) has a start/stop switch; Volvo has no charging control.
    if switch := _find(
        pool, "switch", uid_suffixes=("_charging_switch",), id_suffixes=("_charging",)
    ):
        found[CONF_CAR_CHARGING_SWITCH] = switch

    plug = _find(
        pool,
        "binary_sensor",
        uid_suffixes=("_chargingGunState_binary_sensor",),
        device_class="plug",
    ) or _find(
        pool,
        "sensor",
        translation_keys=("charger_connection_status",),
        uid_suffixes=("_charger_connection_status",),
    )
    if plug:
        found[CONF_PLUG_ENTITY] = plug
    return found


def guess_charger_type(hass: HomeAssistant, charger_entity: str) -> str:
    """Charger type from the integration that owns the picked entity."""
    entry = er.async_get(hass).async_get(charger_entity)
    platform = entry.platform if entry else None
    if platform in V2C_PLATFORMS:
        return CHARGER_V2C
    if platform == "shelly":
        return CHARGER_SHELLY_TOP_AC
    if "v2c" in charger_entity or "evse" in charger_entity:
        return CHARGER_V2C
    return CHARGER_GENERIC


def v2c_host(hass: HomeAssistant, charger_entity: str | None) -> str | None:
    """Address of the V2C charger owning ``charger_entity``, if it can be found.

    Read from the charger's own "IP address" sensor first, since that follows
    the charger when its address changes, then from the ``v2c`` config entry.
    """
    if not charger_entity:
        return None
    sensor = _find(
        _siblings(hass, charger_entity),
        "sensor",
        translation_keys=("ip_address",),
        uid_suffixes=("_ip_address",),
        id_suffixes=("_ip_address",),
    )
    state = hass.states.get(sensor) if sensor else None
    if state is not None and _HOST_RE.fullmatch(state.state):
        return state.state

    entry = er.async_get(hass).async_get(charger_entity)
    if entry is None or not entry.config_entry_id:
        return None
    config_entry = hass.config_entries.async_get_entry(entry.config_entry_id)
    if config_entry is None:
        return None
    return config_entry.data.get("host") or config_entry.data.get("ip_address")


def discover_charger(
    hass: HomeAssistant, charger_entity: str, charger_type: str
) -> dict[str, Any]:
    """Control entities of the charger owning ``charger_entity``."""
    pool = _siblings(hass, charger_entity)
    found: dict[str, Any] = {}

    def put(key: str, entity_id: str | None) -> None:
        if entity_id:
            found[key] = entity_id

    if charger_type == CHARGER_V2C:
        put(
            CONF_DYNAMIC_SWITCH,
            _find(
                pool,
                "switch",
                translation_keys=("dynamic",),
                id_suffixes=("_dynamic_intensity_modulation", "_dynamic"),
            ),
        )
        put(
            CONF_PAUSE_SWITCH,
            _find(
                pool,
                "switch",
                translation_keys=("paused",),
                uid_suffixes=("_paused",),
                id_suffixes=("_pause_session", "_paused"),
            ),
        )
        put(
            CONF_MIN_INTENSITY_NUMBER,
            _find(
                pool,
                "number",
                translation_keys=("min_intensity",),
                uid_suffixes=("_min_intensity",),
                id_suffixes=("_min_intensity", "_minimum_intensity"),
            ),
        )
        intensity = _find(pool, "number", translation_keys=("intensity",))
        if intensity is None:
            # "_intensity" also ends the min / max entities: skip those.
            limits = {"min", "max", "minimum", "maximum"}
            for entry in pool:
                words = set(entry.entity_id.split(".", 1)[-1].split("_"))
                if (
                    entry.domain == "number"
                    and entry.entity_id.endswith("_intensity")
                    and not words & limits
                ):
                    intensity = entry.entity_id
                    break
        put(CONF_INTENSITY_NUMBER, intensity)
        put(
            CONF_PLUG_ENTITY,
            _find(
                pool,
                "binary_sensor",
                translation_keys=("connected",),
                uid_suffixes=("_connected",),
                device_class="plug",
            ),
        )
        put(
            CONF_CHARGE_MODE_SELECT,
            _find(
                pool,
                "select",
                translation_keys=("charge_mode",),
                uid_suffixes=("_charge_mode",),
                id_suffixes=("_charge_mode",),
            ),
        )
        # The charger's own meter reading at the grid connection. Only used
        # to tell solar from grid charging; the charger does the regulating.
        put(
            CONF_GRID_POWER_ENTITY,
            _find(
                pool,
                "sensor",
                translation_keys=("house_power",),
                uid_suffixes=("_house_power",),
                id_suffixes=("_house_power",),
            ),
        )
        # Not by device class: house and solar power are power sensors too.
        put(
            CONF_CHARGER_POWER_ENTITY,
            _find(
                pool,
                "sensor",
                translation_keys=("charge_power",),
                uid_suffixes=("_charge_power",),
                id_suffixes=("_charge_power",),
            ),
        )
        return found

    # Shelly TOP AC / generic: a current limit number + start/stop switch.
    put(
        CONF_CURRENT_NUMBER,
        _find(
            pool,
            "number",
            translation_keys=("current_limit",),
            uid_suffixes=("-number_current_limit",),
            device_class="current",
        ),
    )
    put(
        CONF_CHARGER_SWITCH,
        _find(
            pool,
            "switch",
            translation_keys=("charging",),
            uid_suffixes=("-boolean_start_charging",),
        ),
    )
    put(
        CONF_PLUG_ENTITY,
        _find(
            pool,
            "sensor",
            translation_keys=("charger_state",),
            uid_suffixes=("-enum_work_state",),
        )
        or _find(pool, "binary_sensor", device_class="plug"),
    )
    put(
        CONF_CHARGER_POWER_ENTITY,
        _find(
            pool,
            "sensor",
            uid_suffixes=("-object_total_power",),
            device_class="power",
        ),
    )
    return found


def discover_grid_meter(hass: HomeAssistant) -> dict[str, Any]:
    """Suggest a Shelly energy meter's total power sensor, if there is one."""
    registry = er.async_get(hass)
    shelly = [
        e
        for e in registry.entities.values()
        if e.platform == "shelly" and e.domain == "sensor" and not e.disabled_by
    ]
    # Three-phase total first, then single-phase meters.
    for suffix in ("-total_act_power", "-power_em1"):
        for entry in shelly:
            if (entry.unique_id or "").endswith(suffix):
                return {CONF_GRID_POWER_ENTITY: entry.entity_id}
    return {}


# Settings added after the first release. Entries created before them do not
# have the key at all, so they get the discovered entity; an entry where the
# user cleared the field has the key set to None and is left alone.
LATER_ADDED_KEYS = (
    CONF_CHARGE_MODE_SELECT,
    CONF_CHARGER_POWER_ENTITY,
    CONF_GRID_POWER_ENTITY,
)


def with_discovered_defaults(
    hass: HomeAssistant, config: dict[str, Any]
) -> dict[str, Any]:
    """Config completed with entities for settings it predates."""
    missing = [key for key in LATER_ADDED_KEYS if key not in config]
    if not missing or not config.get(CONF_CHARGER_ENTITY):
        return config
    found = discover_charger(
        hass, config[CONF_CHARGER_ENTITY], config.get(CONF_CHARGER_TYPE, "")
    )
    return {**config, **{key: found[key] for key in missing if key in found}}
