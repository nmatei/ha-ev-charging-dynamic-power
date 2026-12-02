"""Sensors: active charging mode (carries the plan) and target current."""

from __future__ import annotations

from datetime import datetime
from typing import Any

import voluptuous as vol

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorStateClass,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory, UnitOfElectricCurrent, UnitOfPower
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv, entity_platform
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import (
    ATTR_HOURS,
    ATTR_NAME,
    ATTR_PLAN,
    ATTR_PROFILE,
    ATTR_PROFILES,
    CONF_CHARGE_MODE_SELECT,
    CONF_CHARGER_POWER_ENTITY,
    CONF_SOC_ENTITY,
    DOMAIN,
    MODES,
    REGIMES,
    REGULATORS,
    REPORTED_MODES,
    SERVICE_ADD_PROFILE,
    SERVICE_REMOVE_PROFILE,
    SERVICE_RENAME_PROFILE,
    SERVICE_SELECT_PROFILE,
    SERVICE_SET_PLAN,
    STATUSES,
)
from .controller import ChargingController
from .entity import ControllerEntity
from .plan import plan_as_dicts, segment_start


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    controller: ChargingController = hass.data[DOMAIN][entry.entry_id]
    entities: list[SensorEntity] = [
        ChargingModeSensor(controller),
        TargetCurrentSensor(controller),
        RegulatedBySensor(controller),
        SentToChargerSensor(controller),
    ]
    if controller.adapter.settings_in_use:
        entities += [
            ChargerSettingsSensor(controller),
            ChargerPvModeSensor(controller),
            ChargerContractedPowerSensor(controller),
        ]
    async_add_entities(entities)

    platform = entity_platform.async_get_current_platform()
    platform.async_register_entity_service(
        SERVICE_SET_PLAN,
        {vol.Required(ATTR_PLAN): [dict], vol.Optional(ATTR_PROFILE): cv.string},
        "async_set_plan",
    )
    platform.async_register_entity_service(
        SERVICE_SELECT_PROFILE,
        {
            vol.Required(ATTR_PROFILE): cv.string,
            vol.Optional(ATTR_HOURS): vol.All(
                vol.Coerce(float), vol.Range(min=0, max=24 * 30)
            ),
        },
        "async_select_profile",
    )
    platform.async_register_entity_service(
        SERVICE_ADD_PROFILE,
        {vol.Required(ATTR_NAME): cv.string, vol.Optional(ATTR_PLAN): [dict]},
        "async_add_profile",
    )
    platform.async_register_entity_service(
        SERVICE_RENAME_PROFILE,
        {vol.Required(ATTR_PROFILE): cv.string, vol.Required(ATTR_NAME): cv.string},
        "async_rename_profile",
    )
    platform.async_register_entity_service(
        SERVICE_REMOVE_PROFILE,
        {vol.Required(ATTR_PROFILE): cv.string},
        "async_remove_profile",
    )


class ChargingModeSensor(ControllerEntity, SensorEntity):
    """Mode being applied now. Its attributes are what the card reads."""

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = [*MODES, *STATUSES]
    # Plans are configuration, not history.
    _unrecorded_attributes = frozenset({ATTR_PLAN, ATTR_PROFILES, "charge_mode_options"})

    def __init__(self, controller: ChargingController) -> None:
        super().__init__(controller, "charging_mode")

    @property
    def native_value(self) -> str:
        return self.controller.state

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        controller = self.controller
        index = controller.active_index
        attrs: dict[str, Any] = {
            ATTR_PLAN: plan_as_dicts(controller.plan),
            "active_segment": index,
            "segment_from": None,
            "segment_to": None,
            "battery_level": controller.soc,
            # True while battery_level is the last value read, not a live one.
            "battery_stale": controller.soc_stale,
            "battery_entity": controller.config[CONF_SOC_ENTITY],
            "target_current": controller.target_current,
            "last_error": controller.adapter.last_error,
            ATTR_PROFILES: [profile.as_dict() for profile in controller.profiles],
            # "disabled" while the integration is leaving the charger alone;
            # last_profile is then the one it will resume with.
            "active_profile": controller.current_id,
            "last_profile": controller.active_id,
            "outside_hours": controller.outside_hours,
            "next_start": controller.next_start,
            "supports_schedule": controller.adapter.supports_schedule,
            "revert_to": controller.revert_to,
            "revert_at": (
                controller.revert_at.isoformat() if controller.revert_at else None
            ),
            "charger_power_entity": controller.config.get(CONF_CHARGER_POWER_ENTITY),
            "power_source": controller.power_source,
            "charge_mode_options": self._charge_mode_options(),
            # What a fast charge can reach, for the card's "max n kW".
            "max_current": controller.adapter.max_current,
            "phases": controller.adapter.phases,
            "grid_allowance_modes": controller.adapter.grid_allowance_modes,
        }
        if index is not None:
            attrs["segment_from"] = segment_start(controller.plan, index)
            attrs["segment_to"] = controller.plan[index].to
        return attrs

    def _charge_mode_options(self) -> list[str]:
        """Options of the charger's charge-mode select, for the card."""
        entity_id = self.controller.config.get(CONF_CHARGE_MODE_SELECT)
        state = self.hass.states.get(entity_id) if entity_id else None
        return list(state.attributes.get("options") or []) if state else []

    async def async_set_plan(
        self, plan: list[dict[str, Any]], profile: str | None = None
    ) -> None:
        await self.controller.async_set_plan(plan, profile)

    async def async_select_profile(
        self, profile: str, hours: float | None = None
    ) -> None:
        await self.controller.async_select_profile(profile, hours)

    async def async_add_profile(
        self, name: str, plan: list[dict[str, Any]] | None = None
    ) -> None:
        await self.controller.async_add_profile(name, plan)

    async def async_rename_profile(self, profile: str, name: str) -> None:
        await self.controller.async_rename_profile(profile, name)

    async def async_remove_profile(self, profile: str) -> None:
        await self.controller.async_remove_profile(profile)


class TargetCurrentSensor(ControllerEntity, SensorEntity):
    """Current the charger is asked for (unknown while it regulates itself)."""

    _attr_device_class = SensorDeviceClass.CURRENT
    _attr_native_unit_of_measurement = UnitOfElectricCurrent.AMPERE
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, controller: ChargingController) -> None:
        super().__init__(controller, "target_current")

    @property
    def native_value(self) -> float | None:
        return self.controller.target_current


class RegulatedBySensor(ControllerEntity, SensorEntity):
    """Who follows the solar surplus: the charger, this integration, nobody."""

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = REGULATORS
    _attr_entity_category = EntityCategory.DIAGNOSTIC

    def __init__(self, controller: ChargingController) -> None:
        super().__init__(controller, "regulated_by")

    @property
    def native_value(self) -> str | None:
        return self.controller.adapter.regulated_by


class SentToChargerSensor(ControllerEntity, SensorEntity):
    """What the charger was last told to do; the values are the attributes."""

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = REGIMES
    _attr_entity_category = EntityCategory.DIAGNOSTIC

    def __init__(self, controller: ChargingController) -> None:
        super().__init__(controller, "sent_to_charger")

    @property
    def native_value(self) -> str | None:
        return self.controller.adapter.regime

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        return dict(self.controller.adapter.sent)


class ChargerSettingsSensor(ControllerEntity, SensorEntity):
    """When the charger's own settings were last read; they are the attributes.

    Also lists the entities and settings we drive it with, so a wrong one
    can be spotted without opening the options.
    """

    _attr_device_class = SensorDeviceClass.TIMESTAMP
    _attr_entity_category = EntityCategory.DIAGNOSTIC

    def __init__(self, controller: ChargingController) -> None:
        super().__init__(controller, "charger_settings")

    @property
    def native_value(self) -> datetime | None:
        return self.controller.adapter.reported_at

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        adapter = self.controller.adapter
        return {
            **adapter.reported,
            "max_current": adapter.max_current,
            "phases": adapter.phases,
            **adapter.settings_in_use,
        }


class ChargerPvModeSensor(ControllerEntity, SensorEntity):
    """The PV mode the charger says it is in, to hold against what was sent."""

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = REPORTED_MODES
    _attr_entity_category = EntityCategory.DIAGNOSTIC

    def __init__(self, controller: ChargingController) -> None:
        super().__init__(controller, "charger_pv_mode")

    @property
    def native_value(self) -> str | None:
        return self.controller.adapter.reported_mode


class ChargerContractedPowerSensor(ControllerEntity, SensorEntity):
    """The charger's contracted power field: the deviation in PV exclusive."""

    _attr_device_class = SensorDeviceClass.POWER
    _attr_native_unit_of_measurement = UnitOfPower.WATT
    _attr_entity_category = EntityCategory.DIAGNOSTIC

    def __init__(self, controller: ChargingController) -> None:
        super().__init__(controller, "charger_contracted_power")

    @property
    def native_value(self) -> float | None:
        return self.controller.adapter.reported_contracted_power
