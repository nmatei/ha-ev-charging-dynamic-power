"""Select: the active charging profile."""

from __future__ import annotations

from homeassistant.components.select import SelectEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN
from .controller import ChargingController
from .entity import ControllerEntity


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    controller: ChargingController = hass.data[DOMAIN][entry.entry_id]
    async_add_entities([ProfileSelect(controller)])


class ProfileSelect(ControllerEntity, SelectEntity):
    """Switches profile with no time limit; timed switches use the service."""

    def __init__(self, controller: ChargingController) -> None:
        super().__init__(controller, "profile")

    @property
    def options(self) -> list[str]:
        return [profile.name for profile in self.controller.profiles]

    @property
    def current_option(self) -> str:
        return self.controller.active_profile.name

    async def async_select_option(self, option: str) -> None:
        await self.controller.async_select_profile(option)
