"""Chargers that only take a current limit: we do the PV regulation.

Used for the Shelly TOP AC and for any charger exposing a current ``number``
(and optionally a start/stop ``switch``). The surplus is derived from a net
grid power sensor at the grid connection point (positive = import,
negative = export).
"""

from __future__ import annotations

import logging
import math
import time
from typing import Any

from homeassistant.core import HomeAssistant

from ..const import (
    CONF_CHARGER_POWER_ENTITY,
    CONF_CHARGER_SWITCH,
    CONF_CURRENT_NUMBER,
    CONF_GRID_POWER_ENTITY,
    CONF_INVERT_GRID,
    CONF_MAX_CURRENT,
    CONF_PHASES,
    DEFAULT_VOLTAGE,
    MIN_CURRENT,
    MODE_FAST,
    MODE_GRID_PV,
    MODE_OFF,
    MODE_PV_MIN,
    MODE_PV_ONLY,
    MODE_SCHEDULE,
    REGIME_FIXED,
    REGIME_PAUSED,
    REGULATED_BY_INTEGRATION,
    REGULATED_BY_NONE,
)
from ..plan import Segment
from .base import ChargerAdapter, float_state, power_watts
from .regulator import SurplusMeter

_LOGGER = logging.getLogger(__name__)

DEFAULT_MAX_CURRENT = 16
# PV-only: surplus must be missing / present this long before stop / start.
STOP_DELAY_SECONDS = 120
START_DELAY_SECONDS = 60


class CalculatedAdapter(ChargerAdapter):
    """Regulates the charging current from the smart meter reading."""

    def __init__(self, hass: HomeAssistant, config: dict[str, Any]) -> None:
        super().__init__(hass, config)
        self._number: str = config[CONF_CURRENT_NUMBER]
        self._switch: str | None = config.get(CONF_CHARGER_SWITCH)
        self._charger_power: str | None = config.get(CONF_CHARGER_POWER_ENTITY)
        self._grid: str | None = config.get(CONF_GRID_POWER_ENTITY)
        self._invert = bool(config.get(CONF_INVERT_GRID))
        self._phases = int(config.get(CONF_PHASES) or 1)
        self._meter = SurplusMeter(hass, self._grid, self._invert, self._charger_watts)
        self._lacking_since: float | None = None
        self._enough_since: float | None = None
        self._pv_running = False
        self._warned_no_switch = False
        self._now = time.monotonic  # replaceable clock, for tests

    @property
    def charger_key(self) -> str:
        return f"number:{self._number}"

    @property
    def _owned_entities(self) -> list[str]:
        own = [self._number, self._switch]
        return [*super()._owned_entities, *(e for e in own if e)]

    def reset(self) -> None:
        super().reset()
        self._meter.clear()
        self._lacking_since = None
        self._enough_since = None
        self._pv_running = False

    # --- measurements --------------------------------------------------------

    def _limits(self) -> tuple[float, float]:
        low, high = self._number_limits(
            self._number, MIN_CURRENT, DEFAULT_MAX_CURRENT
        )
        configured = self.config.get(CONF_MAX_CURRENT)
        if configured:
            high = min(high, float(configured))
        return low, max(low, high)

    @property
    def max_current(self) -> float | None:
        return self._limits()[1]

    @property
    def phases(self) -> int | None:
        return self._phases

    @property
    def grid_allowance_modes(self) -> list[str]:
        return [MODE_PV_MIN, MODE_PV_ONLY]

    def _charger_watts(self) -> float:
        """Power the charger is drawing right now."""
        measured = power_watts(self.hass, self._charger_power)
        if measured is not None:
            return max(0.0, measured)
        # No power sensor: assume it draws what we asked for while running.
        if self._switch and self._is_on(self._switch) is False:
            return 0.0
        amps = float_state(self.hass, self._number) or 0.0
        return amps * DEFAULT_VOLTAGE * self._phases

    # --- actions -------------------------------------------------------------

    async def _stop(self) -> None:
        self.wants_charging = False
        self.target_current = 0
        if self._switch:
            self.regime = REGIME_PAUSED
            self.sent = {"charging": False}
            await self._set_switch(self._switch, False)
            return
        self.regime = REGIME_FIXED
        self.sent = {"current": self._limits()[0]}
        # Without a start/stop switch the best we can do is the minimum.
        if not self._warned_no_switch:
            self._warned_no_switch = True
            _LOGGER.warning(
                "No start/stop switch configured for %s: charging cannot be "
                "stopped, only limited to the minimum current",
                self._number,
            )
        await self._set_number(self._number, self._limits()[0])

    async def _charge_at(self, amps: float, now: float, *, regulate: bool) -> None:
        """Charge at ``amps``. Regulated changes are rate limited."""
        self.wants_charging = True
        self.target_current = amps
        self.regime = REGIME_FIXED
        self.sent = {"current": amps, "charging": True}
        rate_limited = regulate and self._meter.rate_limited(now)
        if not rate_limited and await self._set_number(self._number, amps):
            self._meter.adjusted(now)
        await self._set_switch(self._switch, True)

    async def async_apply(self, segment: Segment) -> None:
        now = self._now()
        low, high = self._limits()
        mode = segment.mode
        # In the PV modes we decide the current, and whether to charge at all.
        self.regulated_by = (
            REGULATED_BY_INTEGRATION
            if mode in (MODE_PV_MIN, MODE_PV_ONLY)
            else REGULATED_BY_NONE
        )

        if mode == MODE_OFF:
            self._pv_running = False
            self.last_error = None
            await self._stop()
            return

        self.last_error = await self._apply_charge_mode(segment)

        if mode == MODE_SCHEDULE:
            # This kind of charger has no schedule of its own; the card does
            # not offer the mode for it. If a plan carries it anyway, the
            # closest meaning is to leave the charger to itself.
            self._pv_running = False
            self.target_current = None
            self.wants_charging = False
            self.regime = None
            self.sent = {}
            return

        if mode in (MODE_FAST, MODE_GRID_PV):
            self._pv_running = False
            amps = high
            if segment.current:
                amps = min(high, max(low, float(segment.current)))
            await self._charge_at(amps, now, regulate=False)
            return

        surplus = self._meter.amps(now, self._phases, segment.grid_allowance or 0)
        if surplus is None:
            self.last_error = self.last_error or "Grid power sensor unavailable"

        if mode == MODE_PV_MIN:
            self._pv_running = True
            floor = min(high, max(low, float(segment.min_current or low)))
            amps = floor if surplus is None else max(floor, math.floor(surplus))
            await self._charge_at(min(high, amps), now, regulate=True)
            return

        # PV only: charge when the surplus covers the charger's minimum.
        if surplus is None:
            # Without a meter reading we cannot tell; do not draw from grid.
            self._pv_running = False
            await self._stop()
            return

        if surplus >= low:
            self._lacking_since = None
            if self._enough_since is None:
                self._enough_since = now
            if self._pv_running or now - self._enough_since >= START_DELAY_SECONDS:
                self._pv_running = True
                await self._charge_at(
                    min(high, math.floor(surplus)), now, regulate=True
                )
            else:
                await self._stop()
            return

        self._enough_since = None
        if not self._pv_running:
            await self._stop()
            return
        if self._lacking_since is None:
            self._lacking_since = now
        if now - self._lacking_since >= STOP_DELAY_SECONDS:
            self._pv_running = False
            await self._stop()
        else:
            # Ride out a short dip at the minimum current.
            await self._charge_at(low, now, regulate=True)
