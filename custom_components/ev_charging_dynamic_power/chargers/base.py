"""Common base for charger adapters."""

from __future__ import annotations

from abc import ABC, abstractmethod
from datetime import datetime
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
from homeassistant.exceptions import HomeAssistantError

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

    # Whether the charger has a schedule of its own to hand control back to.
    supports_schedule = False
    # Config keys of the entities and settings this adapter works with.
    _setting_keys: tuple[str, ...] = ()

    def __init__(self, hass: HomeAssistant, config: dict[str, Any]) -> None:
        self.hass = hass
        self.config = config
        self.target_current: float | None = None
        self.wants_charging = False
        self.last_error: str | None = None
        # For the diagnostic sensors: who follows the surplus, what the
        # charger was last told, and what it last said about itself.
        self.regulated_by: str | None = None
        self.regime: str | None = None
        self.sent: dict[str, Any] = {}
        self.reported: dict[str, Any] = {}
        self.reported_at: datetime | None = None

    @property
    @abstractmethod
    def charger_key(self) -> str:
        """Identifies the physical charger, to spot instances sharing it."""

    @abstractmethod
    async def async_apply(self, segment: Segment) -> None:
        """Make the charger behave as the segment asks."""

    @property
    def max_current(self) -> float | None:
        """Current a fast charge runs at, for the card. None when unknown."""
        return None

    @property
    def phases(self) -> int | None:
        """Phases the charger charges on right now. None when unknown."""
        return None

    @property
    def grid_allowance_modes(self) -> list[str]:
        """Modes in which this charger can honour a segment's grid allowance."""
        return []

    @property
    def reported_mode(self) -> str | None:
        """The PV mode the charger says it is in. None when it has none."""
        return None

    @property
    def reported_contracted_power(self) -> float | None:
        """The charger's contracted power / deviation field, in watts."""
        return None

    @property
    def settings_mismatch(self) -> bool | None:
        """Whether the charger failed to take what we sent. None: nothing sent."""
        confirmed = self.sent.get("settings_confirmed")
        return None if confirmed is None else not confirmed

    @property
    def settings_in_use(self) -> dict[str, Any]:
        """The entities and settings we drive the charger with."""
        return {key: self.config.get(key) for key in self._setting_keys}

    @property
    def _owned_entities(self) -> list[str]:
        """Charger entities this adapter writes: what a snapshot records."""
        entity_id = self.config.get(CONF_CHARGE_MODE_SELECT)
        return [entity_id] if entity_id else []

    async def async_snapshot(self) -> dict[str, Any]:
        """Record the charger's settings before we start changing them."""
        states: dict[str, str] = {}
        for entity_id in self._owned_entities:
            state = self.hass.states.get(entity_id)
            if state is not None and state.state not in (
                STATE_UNAVAILABLE,
                STATE_UNKNOWN,
            ):
                states[entity_id] = state.state
        return {"states": states}

    async def async_restore(self, snapshot: dict[str, Any] | None) -> None:
        """Put the charger back the way ``async_snapshot`` found it."""
        states = (snapshot or {}).get("states") or {}
        # Values first, on/off last: turning something back on should find
        # its settings already in place.
        for entity_id, value in sorted(
            states.items(), key=lambda item: item[0].startswith("switch.")
        ):
            domain = entity_id.split(".", 1)[0]
            if domain == "switch":
                await self._set_switch(entity_id, value == STATE_ON)
            elif domain == "number":
                low, high = self._number_limits(entity_id, float("-inf"), float("inf"))
                try:
                    number = float(value)
                except ValueError:
                    continue
                # A charger reports 0 A while idle, which it will not accept back.
                if low <= number <= high:
                    await self._set_number(entity_id, number)
            elif domain == "select":
                await self._select_option(entity_id, value)

    async def _select_option(self, entity_id: str, option: str) -> str | None:
        """Choose ``option`` on a select. Returns a message if it has no such option."""
        state = self.hass.states.get(entity_id)
        if state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN, option):
            return None
        if option not in (state.attributes.get("options") or []):
            return f"{option!r} is not offered by {entity_id}"
        _LOGGER.debug("%s -> %s", entity_id, option)
        await self._call("select", "select_option", entity_id, option=option)
        return None

    def reset(self) -> None:
        """Forget regulation state (car unplugged or instance disabled)."""
        self.target_current = None
        self.wants_charging = False
        self.regulated_by = None
        self.regime = None
        self.sent = {}

    async def _apply_charge_mode(self, segment: Segment) -> str | None:
        """Set the charger's charge-mode select if the segment asks for one.

        Returns a message when the segment asks for something impossible.
        """
        entity_id = self.config.get(CONF_CHARGE_MODE_SELECT)
        if not entity_id or not segment.charge_mode or segment.mode == MODE_OFF:
            return None
        error = await self._select_option(entity_id, segment.charge_mode)
        return f"Charge mode {error}" if error else None

    # --- helpers -------------------------------------------------------------

    def _is_on(self, entity_id: str | None) -> bool | None:
        if not entity_id:
            return None
        state = self.hass.states.get(entity_id)
        if state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN):
            return None
        return state.state == STATE_ON

    async def _call(
        self, domain: str, service: str, entity_id: str, **data: Any
    ) -> None:
        """Call an action on a charger entity.

        Charger integrations let their own errors through (a timeout from
        the v2c library is not a HomeAssistantError). Raised as one, so the
        controller reports it and tries again on the next tick.
        """
        try:
            await self.hass.services.async_call(
                domain, service, {ATTR_ENTITY_ID: entity_id, **data}, blocking=True
            )
        except HomeAssistantError:
            raise
        except Exception as err:
            # A timeout has no message of its own.
            reason = str(err) or type(err).__name__
            raise HomeAssistantError(
                f"{domain}.{service} failed on {entity_id}: {reason}"
            ) from err

    async def _set_switch(self, entity_id: str | None, on: bool) -> bool:
        """Turn a switch on/off unless it is already there. True if written."""
        if not entity_id or self._is_on(entity_id) is on:
            return False
        _LOGGER.debug("%s -> %s", entity_id, "on" if on else "off")
        await self._call(
            "switch", SERVICE_TURN_ON if on else SERVICE_TURN_OFF, entity_id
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
        await self._call("number", "set_value", entity_id, value=value)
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
