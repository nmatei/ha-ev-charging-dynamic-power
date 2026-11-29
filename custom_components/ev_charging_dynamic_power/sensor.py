"""Sensors: active charging mode (carries the plan) and target current."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorStateClass,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import UnitOfElectricCurrent
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_platform
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import (
    ATTR_PLAN,
    CONF_SOC_ENTITY,
    DOMAIN,
    MODES,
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
    async_add_entities(
        [ChargingModeSensor(controller), TargetCurrentSensor(controller)]
    )

    platform = entity_platform.async_get_current_platform()
    platform.async_register_entity_service(
        SERVICE_SET_PLAN,
        {vol.Required(ATTR_PLAN): [dict]},
        "async_set_plan",
    )


class ChargingModeSensor(ControllerEntity, SensorEntity):
    """Mode being applied now. Its attributes are what the card reads."""

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = [*MODES, *STATUSES]
    # The plan is configuration, not history.
    _unrecorded_attributes = frozenset({ATTR_PLAN})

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
            "battery_entity": controller.config[CONF_SOC_ENTITY],
            "target_current": controller.target_current,
            "last_error": controller.adapter.last_error,
        }
        if index is not None:
            attrs["segment_from"] = segment_start(controller.plan, index)
            attrs["segment_to"] = controller.plan[index].to
        return attrs

    async def async_set_plan(self, plan: list[dict[str, Any]]) -> None:
        await self.controller.async_set_plan(plan)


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
