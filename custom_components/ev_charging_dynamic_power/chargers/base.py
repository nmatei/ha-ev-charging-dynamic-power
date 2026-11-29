"""Common base for charger adapters."""

from __future__ import annotations

from abc import ABC, abstractmethod
import logging
from typing import Any

from homeassistant.const import (
    ATTR_ENTITY_ID,
    SERVICE_TURN_OFF,
    SERVICE_TURN_ON,
    STATE_ON,
    STATE_UNAVAILABLE,
    STATE_UNKNOWN,
)
from homeassistant.core import HomeAssistant

from ..const import CONF_CHARGE_MODE_SELECT, MODE_OFF
from ..plan import Segment

_LOGGER = logging.getLogger(__name__)


def float_state(hass: HomeAssistant, entity_id: str | None) -> float | None:
    """Numeric state of an entity, or None when missing / not a number."""
    if not entity_id:
        return None
    state = hass.states.get(entity_id)
    if state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN):
        return None
    try:
        return float(state.state)
    except ValueError:
        return None


def power_watts(hass: HomeAssistant, entity_id: str | None) -> float | None:
    """Power of a sensor in watts (handles sensors reporting kW)."""
    value = float_state(hass, entity_id)
    if value is None:
        return None
    unit = hass.states.get(entity_id).attributes.get("unit_of_measurement")
    if unit == "kW":
        return value * 1000
    return value


class ChargerAdapter(ABC):
    """Applies a plan segment to one kind of charger.

    ``async_apply`` is called on every controller evaluation (state changes
    and a periodic tick), so it must be idempotent and only write when
    something actually has to change.
    """

    def __init__(self, hass: HomeAssistant, config: dict[str, Any]) -> None:
        self.hass = hass
        self.config = config
        self.target_current: float | None = None
        self.wants_charging = False
        self.last_error: str | None = None

    @property
    @abstractmethod
    def charger_key(self) -> str:
        """Identifies the physical charger, to spot instances sharing it."""

    @abstractmethod
    async def async_apply(self, segment: Segment) -> None:
        """Make the charger behave as the segment asks."""

    def reset(self) -> None:
        """Forget regulation state (car unplugged or instance disabled)."""
        self.target_current = None
        self.wants_charging = False

    async def _apply_charge_mode(self, segment: Segment) -> str | None:
        """Set the charger's charge-mode select if the segment asks for one.

        Returns a message when the segment asks for something impossible.
        """
        entity_id = self.config.get(CONF_CHARGE_MODE_SELECT)
        wanted = segment.charge_mode
        if not entity_id or not wanted or segment.mode == MODE_OFF:
            return None
        state = self.hass.states.get(entity_id)
        if state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN, wanted):
            return None
        if wanted not in (state.attributes.get("options") or []):
            return f"Charge mode {wanted!r} is not offered by {entity_id}"
        _LOGGER.debug("%s -> %s", entity_id, wanted)
        await self.hass.services.async_call(
            "select",
            "select_option",
            {ATTR_ENTITY_ID: entity_id, "option": wanted},
            blocking=True,
        )
        return None

    # --- helpers -------------------------------------------------------------

    def _is_on(self, entity_id: str | None) -> bool | None:
        if not entity_id:
            return None
        state = self.hass.states.get(entity_id)
        if state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN):
            return None
        return state.state == STATE_ON

    async def _set_switch(self, entity_id: str | None, on: bool) -> bool:
        """Turn a switch on/off unless it is already there. True if written."""
        if not entity_id or self._is_on(entity_id) is on:
            return False
        _LOGGER.debug("%s -> %s", entity_id, "on" if on else "off")
        await self.hass.services.async_call(
            "switch",
            SERVICE_TURN_ON if on else SERVICE_TURN_OFF,
            {ATTR_ENTITY_ID: entity_id},
            blocking=True,
        )
        return True

    async def _set_number(self, entity_id: str | None, value: float) -> bool:
        """Set a number unless it already has that value. True if written."""
        if not entity_id:
            return False
        current = float_state(self.hass, entity_id)
        if current is not None and abs(current - value) < 0.01:
            return False
        _LOGGER.debug("%s -> %s", entity_id, value)
        await self.hass.services.async_call(
            "number",
            "set_value",
            {ATTR_ENTITY_ID: entity_id, "value": value},
            blocking=True,
        )
        return True

    def _number_limits(
        self, entity_id: str | None, default_min: float, default_max: float
    ) -> tuple[float, float]:
        """Min/max a number entity accepts."""
        state = self.hass.states.get(entity_id) if entity_id else None
        if state is None:
            return default_min, default_max
        try:
            return (
                float(state.attributes.get("min", default_min)),
                float(state.attributes.get("max", default_max)),
            )
        except (TypeError, ValueError):
            return default_min, default_max
