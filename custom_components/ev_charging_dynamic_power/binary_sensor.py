"""Binary sensor: the charger did not take the settings we sent."""

from __future__ import annotations

from homeassistant.components.binary_sensor import (
    BinarySensorDeviceClass,
    BinarySensorEntity,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN
from .controller import ChargingController
from .entity import ControllerEntity


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    controller: ChargingController = hass.data[DOMAIN][entry.entry_id]
    # Only chargers with settings of their own to confirm.
    if controller.adapter.settings_in_use:
        async_add_entities([SettingsMismatchSensor(controller)])


class SettingsMismatchSensor(ControllerEntity, BinarySensorEntity):
    """On while the charger is not known to hold the settings we sent."""

    _attr_device_class = BinarySensorDeviceClass.PROBLEM
    _attr_entity_category = EntityCategory.DIAGNOSTIC

    def __init__(self, controller: ChargingController) -> None:
        super().__init__(controller, "settings_mismatch")

    @property
    def is_on(self) -> bool | None:
        return self.controller.adapter.settings_mismatch
