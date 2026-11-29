"""Shared fixtures."""

from __future__ import annotations

from typing import Any

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry

from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.setup import async_setup_component

from custom_components.ev_charging_dynamic_power.const import DOMAIN


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    """Let Home Assistant load the integration from custom_components."""
    yield


class Calls:
    """Stands in for the charger's switch / number entities.

    Records the service calls made on them and mirrors each into the state
    machine, like a real entity would. Calls for the integration's own
    switch are passed on to the real entity.
    """

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.log: list[tuple[str, str, Any]] = []

    async def async_install(self) -> None:
        # Set the real components up first, then take over their services;
        # otherwise loading our platforms would register over the stand-ins.
        assert await async_setup_component(self.hass, "switch", {})
        assert await async_setup_component(self.hass, "number", {})
        for service in ("turn_on", "turn_off"):
            self.hass.services.async_register("switch", service, self._switch)
        self.hass.services.async_register("number", "set_value", self._number)
        assert await async_setup_component(self.hass, "select", {})
        self.hass.services.async_register("select", "select_option", self._select)

    async def _select(self, call: ServiceCall) -> None:
        entity_id = call.data["entity_id"]
        own = self.hass.data["select"].get_entity(entity_id)
        if own is not None:
            await own.async_select_option(call.data["option"])
            return
        self.log.append((entity_id, "select_option", call.data["option"]))
        old = self.hass.states.get(entity_id)
        self.hass.states.async_set(
            entity_id, call.data["option"], old.attributes if old else None
        )

    async def _switch(self, call: ServiceCall) -> None:
        entity_id = call.data["entity_id"]
        own = self.hass.data["switch"].get_entity(entity_id)
        if own is not None:
            await getattr(own, f"async_{call.service}")()
            return
        state = "on" if call.service == "turn_on" else "off"
        self.log.append((entity_id, call.service, None))
        self.hass.states.async_set(entity_id, state)

    async def _number(self, call: ServiceCall) -> None:
        entity_id = call.data["entity_id"]
        self.log.append((entity_id, "set_value", call.data["value"]))
        old = self.hass.states.get(entity_id)
        self.hass.states.async_set(
            entity_id, str(call.data["value"]), old.attributes if old else None
        )

    def clear(self) -> None:
        self.log.clear()

    def for_entity(self, entity_id: str) -> list[tuple[str, Any]]:
        return [(svc, value) for eid, svc, value in self.log if eid == entity_id]


@pytest.fixture
async def calls(hass: HomeAssistant) -> Calls:
    recorder = Calls(hass)
    await recorder.async_install()
    return recorder


async def setup_entry(
    hass: HomeAssistant, data: dict[str, Any], title: str = "Car"
) -> MockConfigEntry:
    entry = MockConfigEntry(domain=DOMAIN, title=title, data=data)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry

