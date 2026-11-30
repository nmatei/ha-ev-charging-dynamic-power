"""V2C Trydan: the charger regulates PV charging itself.

We only select what it should do: toggle its dynamic modulation, set the
minimum / fixed intensity, pause it, and choose the dynamic power mode
(PV + minimum vs PV exclusive). That last one is not exposed by the Home
Assistant ``v2c`` integration, so it is written straight to the charger's
local HTTP API when its address is known.
"""

from __future__ import annotations

import asyncio
import logging
import time
from typing import Any

import aiohttp

from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from ..const import (
    CONF_CHARGE_MODE_SELECT,
    CONF_CHARGER_ENTITY,
    CONF_DYNAMIC_SWITCH,
    CONF_INTENSITY_NUMBER,
    CONF_MAX_CURRENT,
    CONF_MIN_INTENSITY_NUMBER,
    CONF_PAUSE_SWITCH,
    CONF_V2C_HOST,
    CONF_V2C_SWAP_PV_MODES,
    MAX_CURRENT,
    MIN_CURRENT,
    MODE_FAST,
    MODE_GRID_PV,
    MODE_OFF,
    MODE_PV_MIN,
    MODE_SCHEDULE,
    V2C_MODE_PV_MIN,
    V2C_MODE_PV_ONLY,
    V2C_MODE_SCHEDULE,
)
from ..discovery import v2c_host
from ..plan import Segment
from .base import ChargerAdapter

_LOGGER = logging.getLogger(__name__)

HTTP_TIMEOUT = aiohttp.ClientTimeout(total=10)
# How long a confirmed dynamic power mode is trusted before reading it again
# (the V2C app or its schedule may change it behind our back).
MODE_RECHECK_SECONDS = 300
# Do not hammer an unreachable charger.
MODE_RETRY_SECONDS = 60
# Options of the charge-mode select that say how many phases are in use;
# "mixed" lets the charger choose, so it is left out.
CHARGE_MODE_PHASES = {"monophasic": 1, "threephasic": 3}


class V2CAdapter(ChargerAdapter):
    """Native-regulation adapter for V2C Trydan."""

    supports_schedule = True

    def __init__(self, hass: HomeAssistant, config: dict[str, Any]) -> None:
        super().__init__(hass, config)
        self._dynamic: str | None = config.get(CONF_DYNAMIC_SWITCH)
        self._pause: str | None = config.get(CONF_PAUSE_SWITCH)
        self._intensity: str | None = config.get(CONF_INTENSITY_NUMBER)
        self._min_intensity: str | None = config.get(CONF_MIN_INTENSITY_NUMBER)
        self._confirmed_mode: int | None = None
        self._confirmed_at = 0.0
        self._failed_at = 0.0
        self._power_mode_error: str | None = None

    @property
    def charger_key(self) -> str:
        return f"v2c:{self._dynamic or self._pause}"

    @property
    def _host(self) -> str | None:
        """The charger's address, found from its entities; never asked for.

        Looked up each time, so it follows the charger if its address
        changes. Entries created when the address was a setting keep theirs
        as a fallback.
        """
        return v2c_host(
            self.hass, self.config.get(CONF_CHARGER_ENTITY)
        ) or self.config.get(CONF_V2C_HOST)

    @property
    def _owned_entities(self) -> list[str]:
        own = [self._intensity, self._min_intensity, self._dynamic, self._pause]
        return [*super()._owned_entities, *(e for e in own if e)]

    async def async_snapshot(self) -> dict[str, Any]:
        snapshot = await super().async_snapshot()
        mode = await self._read_power_mode()
        if mode is not None:
            snapshot["power_mode"] = mode
        return snapshot

    async def async_restore(self, snapshot: dict[str, Any] | None) -> None:
        # With nothing recorded (the instance was already running when
        # snapshots were introduced) the app's schedule is the best guess at
        # how the charger was set up.
        mode = (snapshot or {}).get("power_mode", V2C_MODE_SCHEDULE)
        self._confirmed_mode = None
        self._failed_at = 0.0
        await self._ensure_power_mode(int(mode))
        await super().async_restore(snapshot)
        self._confirmed_mode = None

    def _power_mode_value(self, mode: str) -> int:
        if mode == MODE_SCHEDULE:
            return V2C_MODE_SCHEDULE
        pv_min, pv_only = V2C_MODE_PV_MIN, V2C_MODE_PV_ONLY
        if self.config.get(CONF_V2C_SWAP_PV_MODES):
            pv_min, pv_only = pv_only, pv_min
        return pv_min if mode == MODE_PV_MIN else pv_only

    def _max_current(self) -> float:
        low, high = self._number_limits(self._intensity, MIN_CURRENT, MAX_CURRENT)
        configured = self.config.get(CONF_MAX_CURRENT)
        if configured:
            high = min(high, float(configured))
        return max(low, high)

    @property
    def max_current(self) -> float | None:
        return self._max_current()

    @property
    def phases(self) -> int | None:
        entity_id = self.config.get(CONF_CHARGE_MODE_SELECT)
        state = self.hass.states.get(entity_id) if entity_id else None
        return CHARGE_MODE_PHASES.get(state.state) if state else None

    async def async_apply(self, segment: Segment) -> None:
        mode = segment.mode
        self.wants_charging = mode != MODE_OFF

        if mode == MODE_OFF:
            self.target_current = 0
            self.last_error = None
            await self._set_switch(self._pause, True)
            return

        error = await self._apply_charge_mode(segment)
        pv_mode = mode not in (MODE_FAST, MODE_GRID_PV)

        if mode in (MODE_FAST, MODE_GRID_PV):
            amps = self._max_current()
            if segment.current:
                amps = min(amps, float(segment.current))
            self.target_current = amps
            await self._set_switch(self._dynamic, False)
            await self._set_number(self._intensity, amps)
        else:
            # PV modes: the charger modulates between its min and max.
            # Schedule: it follows the profiles set up in its own app.
            self.target_current = None
            await self._ensure_power_mode(self._power_mode_value(mode))
            if mode == MODE_PV_MIN:
                await self._set_number(
                    self._min_intensity, float(segment.min_current or MIN_CURRENT)
                )
            await self._set_switch(self._dynamic, True)

        await self._set_switch(self._pause, False)
        self.last_error = error or (self._power_mode_error if pv_mode else None)

    # --- local HTTP API ------------------------------------------------------

    async def _read_power_mode(self) -> int | None:
        """The charger's DynamicPowerMode, or None when it cannot be read."""
        host = self._host
        if not host:
            return None
        try:
            # Reading the body releases the connection, so no context manager.
            resp = await async_get_clientsession(self.hass).get(
                f"http://{host}/RealTimeData", timeout=HTTP_TIMEOUT
            )
            resp.raise_for_status()
            data = await resp.json(content_type=None)
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError) as err:
            _LOGGER.debug("V2C RealTimeData not read from %s: %s", host, err)
            return None
        mode = data.get("DynamicPowerMode")
        return mode if isinstance(mode, int) else None

    async def _ensure_power_mode(self, wanted: int) -> None:
        """Make sure the charger's DynamicPowerMode is ``wanted``."""
        host = self._host
        if not host:
            return
        now = time.monotonic()
        if (
            self._confirmed_mode == wanted
            and now - self._confirmed_at < MODE_RECHECK_SECONDS
        ):
            return
        if self._failed_at and now - self._failed_at < MODE_RETRY_SECONDS:
            return

        session = async_get_clientsession(self.hass)
        try:
            resp = await session.get(
                f"http://{host}/RealTimeData", timeout=HTTP_TIMEOUT
            )
            resp.raise_for_status()
            data = await resp.json(content_type=None)
            current = data.get("DynamicPowerMode")
            if current != wanted:
                _LOGGER.debug("V2C DynamicPowerMode %s -> %s", current, wanted)
                resp = await session.get(
                    f"http://{host}/write/DynamicPowerMode={wanted}",
                    timeout=HTTP_TIMEOUT,
                )
                resp.raise_for_status()
                body = (await resp.text()).strip()
                if "ERROR" in body.upper():
                    raise ValueError(f"charger answered {body!r}")
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError) as err:
            self._failed_at = now
            self._confirmed_mode = None
            self._power_mode_error = f"V2C dynamic power mode not set: {err}"
            _LOGGER.warning("%s (%s)", self._power_mode_error, host)
            return

        self._failed_at = 0.0
        self._confirmed_mode = wanted
        self._confirmed_at = now
        self._power_mode_error = None
