"""Decides which plan segment applies and asks the charger adapter for it."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from datetime import timedelta
import logging
import time
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import (
    ATTR_ENTITY_ID,
    SERVICE_TURN_ON,
    STATE_OFF,
    STATE_UNAVAILABLE,
    STATE_UNKNOWN,
)
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import (
    async_track_state_change_event,
    async_track_time_interval,
)
from homeassistant.helpers.storage import Store

from .chargers import ChargerAdapter, create_adapter
from .chargers.base import float_state
from .const import (
    CONF_CAR_CHARGING_SWITCH,
    CONF_PLUG_ENTITY,
    CONF_SOC_ENTITY,
    DOMAIN,
    MODE_OFF,
    STATUS_DISABLED,
    STATUS_UNPLUGGED,
    STATUS_WAITING,
    TICK_SECONDS,
)
from .plan import (
    DEFAULT_PLAN,
    PlanError,
    Segment,
    plan_as_dicts,
    segment_index_for_soc,
    validate_plan,
)

_LOGGER = logging.getLogger(__name__)

STORAGE_VERSION = 1
# States of a plug / charger-state entity that mean "no car connected".
UNPLUGGED_STATES = {
    STATE_OFF,
    "disconnected",
    "not_connected",
    "unplugged",
    "fault",
    "charger_free",
    "charger_free_fault",
}
# Do not ask the car to start charging more often than this.
CAR_START_RETRY_SECONDS = 300


class ChargingController:
    """One car + charger pair following one charging plan."""

    def __init__(
        self, hass: HomeAssistant, entry: ConfigEntry, config: dict[str, Any]
    ) -> None:
        self.hass = hass
        self.entry = entry
        self.config: dict[str, Any] = config
        self.adapter: ChargerAdapter = create_adapter(hass, self.config)
        self.plan: list[Segment] = validate_plan(DEFAULT_PLAN)
        self.enabled = True
        self.active_index: int | None = None
        self.status: str = STATUS_WAITING
        self.soc: float | None = None
        self._store: Store[dict[str, Any]] = Store(
            hass, STORAGE_VERSION, f"{DOMAIN}.{entry.entry_id}"
        )
        self._lock = asyncio.Lock()
        self._listeners: list[Callable[[], None]] = []
        self._unsubs: list[CALLBACK_TYPE] = []
        self._last_car_start = 0.0

    # --- lifecycle -----------------------------------------------------------

    async def async_start(self) -> None:
        stored = await self._store.async_load()
        if stored:
            self.enabled = bool(stored.get("enabled", True))
            try:
                self.plan = validate_plan(stored.get("plan"))
            except PlanError as err:
                _LOGGER.warning("Stored plan ignored, using the default: %s", err)

        if self.enabled and self._charger_in_use():
            # Two plans driving one charger would fight over it. The newest
            # instance starts off; turning it on turns the other one off.
            self.enabled = False
            await self._save()

        # Charger entities are deliberately not tracked: they are re-checked
        # on the periodic tick, which keeps us from instantly undoing every
        # manual change made on the charger.
        tracked = [
            self.config[CONF_SOC_ENTITY],
            self.config.get(CONF_PLUG_ENTITY),
            self.config.get(CONF_CAR_CHARGING_SWITCH),
        ]
        self._unsubs.append(
            async_track_state_change_event(
                self.hass, [e for e in tracked if e], self._handle_state_change
            )
        )
        self._unsubs.append(
            async_track_time_interval(
                self.hass, self._handle_tick, timedelta(seconds=TICK_SECONDS)
            )
        )
        await self.async_evaluate()

    async def async_stop(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()

    async def async_remove_storage(self) -> None:
        await self._store.async_remove()

    @callback
    def async_add_listener(self, listener: Callable[[], None]) -> CALLBACK_TYPE:
        self._listeners.append(listener)

        @callback
        def remove() -> None:
            self._listeners.remove(listener)

        return remove

    @callback
    def _notify(self) -> None:
        for listener in list(self._listeners):
            listener()

    async def _save(self) -> None:
        await self._store.async_save(
            {"enabled": self.enabled, "plan": plan_as_dicts(self.plan)}
        )

    # --- public state --------------------------------------------------------

    @property
    def state(self) -> str:
        """Active charging mode, or why no mode is being applied."""
        if self.active_index is not None:
            return self.plan[self.active_index].mode
        return self.status

    @property
    def target_current(self) -> float | None:
        if self.active_index is None:
            return None
        return self.adapter.target_current

    # --- commands ------------------------------------------------------------

    async def async_set_plan(self, raw: Any) -> None:
        try:
            self.plan = validate_plan(raw)
        except PlanError as err:
            raise HomeAssistantError(str(err)) from err
        self.active_index = None  # boundaries moved: no hysteresis carry-over
        await self._save()
        await self.async_evaluate()

    def _charger_in_use(self) -> list[ChargingController]:
        """Other enabled instances driving the same physical charger."""
        return [
            other
            for other in self.hass.data.get(DOMAIN, {}).values()
            if other is not self
            and other.enabled
            and other.adapter.charger_key == self.adapter.charger_key
        ]

    async def async_set_enabled(self, enabled: bool) -> None:
        if enabled:
            # One charger can only follow one plan at a time.
            for other in self._charger_in_use():
                await other.async_set_enabled(False)
        self.enabled = enabled
        await self._save()
        await self.async_evaluate()

    # --- evaluation ----------------------------------------------------------

    @callback
    def _handle_state_change(self, event: Event) -> None:
        self.hass.async_create_task(self.async_evaluate())

    async def _handle_tick(self, _now: Any) -> None:
        await self.async_evaluate()

    def _plugged(self) -> bool | None:
        """True/False when known, None when the plug state is not known."""
        entity_id = self.config.get(CONF_PLUG_ENTITY)
        if not entity_id:
            return True  # nothing to check against: assume a car is there
        state = self.hass.states.get(entity_id)
        if state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN):
            return None
        return state.state not in UNPLUGGED_STATES

    async def async_evaluate(self) -> None:
        async with self._lock:
            try:
                await self._evaluate()
            except HomeAssistantError as err:
                # A charger entity refused a command: report it, try again
                # on the next tick.
                self.adapter.last_error = str(err)
                _LOGGER.warning("%s: %s", self.entry.title, err)
            self._notify()

    async def _evaluate(self) -> None:
        soc = float_state(self.hass, self.config[CONF_SOC_ENTITY])
        if soc is not None:
            self.soc = soc

        if not self.enabled:
            self._idle(STATUS_DISABLED)
            return

        plugged = self._plugged()
        if plugged is False:
            self._idle(STATUS_UNPLUGGED)
            return
        if plugged is None or soc is None:
            # Not enough information: leave the charger as it is.
            if self.active_index is None:
                self.status = STATUS_WAITING
            return

        index = segment_index_for_soc(self.plan, soc, self.active_index)
        if index != self.active_index:
            _LOGGER.info(
                "%s: battery %s%% -> segment %s (%s)",
                self.entry.title,
                soc,
                index + 1,
                self.plan[index].mode,
            )
        self.active_index = index
        segment = self.plan[index]
        await self.adapter.async_apply(segment)
        await self._start_car_if_needed(segment)

    def _idle(self, status: str) -> None:
        self.active_index = None
        self.status = status
        self.adapter.reset()

    async def _start_car_if_needed(self, segment: Segment) -> None:
        """Some cars (MG) do not resume by themselves on an idle cable."""
        entity_id = self.config.get(CONF_CAR_CHARGING_SWITCH)
        if not entity_id or segment.mode == MODE_OFF:
            return
        if not self.adapter.wants_charging:
            return
        state = self.hass.states.get(entity_id)
        if state is None or state.state != STATE_OFF:
            return
        now = time.monotonic()
        if self._last_car_start and now - self._last_car_start < CAR_START_RETRY_SECONDS:
            return
        self._last_car_start = now
        _LOGGER.debug("%s: asking the car to start charging", self.entry.title)
        await self.hass.services.async_call(
            "switch", SERVICE_TURN_ON, {ATTR_ENTITY_ID: entity_id}, blocking=True
        )

