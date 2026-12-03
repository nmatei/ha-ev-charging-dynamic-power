"""V2C Trydan: the charger regulates PV charging itself.

We only select what it should do: toggle its dynamic modulation, set the
minimum / fixed intensity, pause it, and choose the dynamic power mode
(PV + minimum vs PV exclusive). That last one is not exposed by the Home
Assistant ``v2c`` integration, so it is written straight to the charger's
local HTTP API when its address is known.

A segment's grid allowance is the charger's own "power deviation" in PV
exclusive. PV + minimum has no such setting, so a segment with an allowance
there is regulated by us instead, through the fixed intensity.
"""

from __future__ import annotations

import asyncio
import logging
import math
import time
from typing import Any

import aiohttp

from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.util import dt as dt_util

from ..const import (
    CONF_CHARGE_MODE_SELECT,
    CONF_CHARGER_ENTITY,
    CONF_CHARGER_POWER_ENTITY,
    CONF_CONTRACTED_POWER,
    CONF_DYNAMIC_SWITCH,
    CONF_GRID_POWER_ENTITY,
    CONF_INTENSITY_NUMBER,
    CONF_INVERT_GRID,
    CONF_MAX_CURRENT,
    CONF_MIN_INTENSITY_NUMBER,
    CONF_PAUSE_SWITCH,
    CONF_V2C_HOST,
    CONF_V2C_SWAP_PV_MODES,
    DEFAULT_VOLTAGE,
    MAX_CURRENT,
    MIN_CURRENT,
    MODE_FAST,
    MODE_GRID_PV,
    MODE_OFF,
    MODE_PV_MIN,
    MODE_PV_ONLY,
    MODE_SCHEDULE,
    REGIME_FIXED,
    REGIME_PAUSED,
    REGULATED_BY_CHARGER,
    REGULATED_BY_INTEGRATION,
    REGULATED_BY_NONE,
    REPORTED_MODE_OTHER,
    V2C_MODE_PV_MIN,
    V2C_MODE_PV_ONLY,
    V2C_MODE_SCHEDULE,
)
from ..discovery import v2c_host
from ..plan import Segment
from .base import ChargerAdapter, power_watts
from .regulator import SurplusMeter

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
# Local API fields. ContractedPower has two meanings: the power deviation to
# hold against the grid in PV exclusive, the site's contracted power (house +
# charger) in every other mode.
POWER_MODE = "DynamicPowerMode"
CONTRACTED_POWER = "ContractedPower"
# What the diagnostic sensor shows of the charger's RealTimeData.
REPORTED_FIELDS = (
    "FirmwareVersion",
    POWER_MODE,
    CONTRACTED_POWER,
    "Dynamic",
    "PauseDynamic",
    "MinIntensity",
    "MaxIntensity",
    "Paused",
)


class V2CAdapter(ChargerAdapter):
    """Native-regulation adapter for V2C Trydan."""

    supports_schedule = True
    _setting_keys = (
        CONF_DYNAMIC_SWITCH,
        CONF_PAUSE_SWITCH,
        CONF_INTENSITY_NUMBER,
        CONF_MIN_INTENSITY_NUMBER,
        CONF_CHARGE_MODE_SELECT,
        CONF_CHARGER_POWER_ENTITY,
        CONF_GRID_POWER_ENTITY,
        CONF_V2C_SWAP_PV_MODES,
        CONF_CONTRACTED_POWER,
    )

    def __init__(self, hass: HomeAssistant, config: dict[str, Any]) -> None:
        super().__init__(hass, config)
        self._dynamic: str | None = config.get(CONF_DYNAMIC_SWITCH)
        self._pause: str | None = config.get(CONF_PAUSE_SWITCH)
        self._intensity: str | None = config.get(CONF_INTENSITY_NUMBER)
        self._min_intensity: str | None = config.get(CONF_MIN_INTENSITY_NUMBER)
        self._confirmed: dict[str, int] | None = None
        self._confirmed_at = 0.0
        self._failed_at = 0.0
        self._power_mode_error: str | None = None
        self._meter = SurplusMeter(
            hass,
            config.get(CONF_GRID_POWER_ENTITY),
            bool(config.get(CONF_INVERT_GRID)),
            self._charger_watts,
        )
        self._now = time.monotonic  # replaceable clock, for tests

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

    def reset(self) -> None:
        super().reset()
        self._meter.clear()

    @property
    def settings_in_use(self) -> dict[str, Any]:
        return {**super().settings_in_use, "host": self._host}

    @property
    def reported_mode(self) -> str | None:
        value = self.reported.get(POWER_MODE)
        if value is None:
            return None
        for mode in (MODE_SCHEDULE, MODE_PV_MIN, MODE_PV_ONLY):
            if self._power_mode_value(mode) == value:
                return mode
        return REPORTED_MODE_OTHER

    @property
    def reported_contracted_power(self) -> float | None:
        value = self.reported.get(CONTRACTED_POWER)
        return float(value) if isinstance(value, (int, float)) else None

    @property
    def _contracted_power(self) -> int | None:
        """The site's contracted power, when the owner told us."""
        value = self.config.get(CONF_CONTRACTED_POWER)
        return int(value) if value else None

    async def async_snapshot(self) -> dict[str, Any]:
        snapshot = await super().async_snapshot()
        data = await self._read_settings()
        if isinstance(data.get(POWER_MODE), int):
            snapshot["power_mode"] = data[POWER_MODE]
        # Only recorded when we may change it.
        power = data.get(CONTRACTED_POWER)
        if self._contracted_power is not None and isinstance(power, (int, float)):
            snapshot["contracted_power"] = int(power)
        return snapshot

    async def async_restore(self, snapshot: dict[str, Any] | None) -> None:
        # With nothing recorded (the instance was already running when
        # snapshots were introduced) the app's schedule is the best guess at
        # how the charger was set up.
        mode = int((snapshot or {}).get("power_mode", V2C_MODE_SCHEDULE))
        exclusive = mode == self._power_mode_value(MODE_PV_ONLY)
        power = (snapshot or {}).get("contracted_power")
        if power is None and not exclusive:
            # Nothing recorded: do not leave a deviation of ours where the
            # charger will read it as the contracted power.
            power = self._contracted_power
        self._confirmed = None
        self._failed_at = 0.0
        await self._ensure_settings(self._settings(mode, power, exclusive))
        await super().async_restore(snapshot)
        self._confirmed = None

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

    @property
    def _regulates(self) -> bool:
        """Whether we can regulate ourselves: a grid reading and the intensity."""
        return bool(self.config.get(CONF_GRID_POWER_ENTITY) and self._intensity)

    @property
    def grid_allowance_modes(self) -> list[str]:
        modes = [MODE_PV_MIN] if self._regulates else []
        if self._contracted_power is not None and self._host:
            modes.append(MODE_PV_ONLY)
        return modes

    def _regulation_phases(self, segment: Segment) -> int:
        """Phases to convert watts to amps with while we regulate."""
        phases = CHARGE_MODE_PHASES.get(segment.charge_mode or "") or self.phases
        if phases:
            return phases
        # "mixed" leaves the choice to the charger: assume three, so the
        # current we ask for cannot draw more than the surplus.
        return 3 if self.config.get(CONF_CHARGE_MODE_SELECT) else 1

    def _charger_watts(self) -> float:
        """Power the charger is drawing right now."""
        measured = power_watts(self.hass, self.config.get(CONF_CHARGER_POWER_ENTITY))
        if measured is not None:
            return max(0.0, measured)
        # No power sensor: assume it draws what we last asked for.
        return (self.target_current or 0.0) * DEFAULT_VOLTAGE * (self.phases or 1)

    @staticmethod
    def _settings(
        mode: int | None, contracted: int | None, power_first: bool
    ) -> dict[str, int]:
        """Local API fields to set, in the order to write them.

        The charger must never read the contracted power as a deviation (it
        would charge from the grid), so entering PV exclusive writes the
        deviation first and leaving it writes the mode first.
        """
        fields: dict[str, int] = {}
        if mode is not None:
            fields[POWER_MODE] = mode
        if contracted is not None:
            fields[CONTRACTED_POWER] = contracted
        return dict(reversed(fields.items())) if power_first else fields

    def _wanted_settings(self, segment: Segment) -> dict[str, int]:
        mode = segment.mode
        contracted = self._contracted_power
        if mode == MODE_SCHEDULE:
            # The app's schedule sets its own power per period.
            return self._settings(V2C_MODE_SCHEDULE, None, False)
        if mode == MODE_PV_ONLY:
            deviation = None if contracted is None else segment.grid_allowance or 0
            return self._settings(self._power_mode_value(mode), deviation, True)
        if mode == MODE_PV_MIN and not self._regulated(segment):
            return self._settings(self._power_mode_value(mode), contracted, False)
        # Fixed intensity: the dynamic power mode does not matter, but a
        # deviation left behind would be read as the contracted power.
        return self._settings(None, contracted, False)

    def _regulated(self, segment: Segment) -> bool:
        """PV + minimum with an allowance: the charger cannot, so we regulate."""
        return (
            segment.mode == MODE_PV_MIN
            and bool(segment.grid_allowance)
            and self._regulates
        )

    async def async_apply(self, segment: Segment) -> None:
        mode = segment.mode
        self.wants_charging = mode != MODE_OFF

        if mode == MODE_OFF:
            self.target_current = 0
            self.last_error = None
            self.regulated_by = REGULATED_BY_NONE
            self.regime = REGIME_PAUSED
            self.sent = {"paused": True}
            await self._set_switch(self._pause, True)
            return

        error = await self._apply_charge_mode(segment)
        wanted = self._wanted_settings(segment)
        await self._ensure_settings(wanted)
        sent: dict[str, Any] = {"paused": False}
        if segment.charge_mode and self.config.get(CONF_CHARGE_MODE_SELECT):
            sent["charge_mode"] = segment.charge_mode
        if self._host and wanted:
            if POWER_MODE in wanted:
                sent["dynamic_power_mode"] = wanted[POWER_MODE]
            if CONTRACTED_POWER in wanted:
                sent["contracted_power"] = wanted[CONTRACTED_POWER]
            # False until the charger has been seen holding these values.
            sent["settings_confirmed"] = self._confirmed == wanted

        if mode in (MODE_FAST, MODE_GRID_PV):
            amps = self._max_current()
            if segment.current:
                amps = min(amps, float(segment.current))
            self.target_current = amps
            self.regulated_by = REGULATED_BY_NONE
            self.regime = REGIME_FIXED
            sent.update(dynamic_modulation=False, intensity=amps)
            await self._set_switch(self._dynamic, False)
            await self._set_number(self._intensity, amps)
        elif self._regulated(segment):
            error = error or await self._regulate(segment)
            self.regulated_by = REGULATED_BY_INTEGRATION
            self.regime = REGIME_FIXED
            sent.update(dynamic_modulation=False, intensity=self.target_current)
        else:
            # PV modes: the charger modulates between its min and max.
            # Schedule: it follows the profiles set up in its own app.
            self.target_current = None
            self.regulated_by = REGULATED_BY_CHARGER
            self.regime = mode
            sent["dynamic_modulation"] = True
            if mode == MODE_PV_MIN:
                floor = float(segment.min_current or MIN_CURRENT)
                sent["min_intensity"] = floor
                await self._set_number(self._min_intensity, floor)
            await self._set_switch(self._dynamic, True)

        self.sent = sent
        await self._set_switch(self._pause, False)
        self.last_error = error or self._power_mode_error

    async def _regulate(self, segment: Segment) -> str | None:
        """Follow the surplus plus the allowance, never under the minimum."""
        now = self._now()
        low, _ = self._number_limits(self._intensity, MIN_CURRENT, MAX_CURRENT)
        high = self._max_current()
        floor = min(high, max(low, float(segment.min_current or MIN_CURRENT)))
        surplus = self._meter.amps(
            now, self._regulation_phases(segment), segment.grid_allowance or 0
        )
        amps = floor if surplus is None else min(high, max(floor, math.floor(surplus)))
        self.target_current = amps
        # Taking over from the charger's own modulation is not a regulation
        # step: set the current at once.
        taking_over = await self._set_switch(self._dynamic, False)
        if taking_over or not self._meter.rate_limited(now):
            if await self._set_number(self._intensity, amps):
                self._meter.adjusted(now)
        return None if surplus is not None else "Grid power sensor unavailable"

    # --- local HTTP API ------------------------------------------------------

    async def _read_settings(self) -> dict[str, Any]:
        """The charger's RealTimeData; empty when it cannot be read."""
        host = self._host
        if not host:
            return {}
        try:
            # Reading the body releases the connection, so no context manager.
            resp = await async_get_clientsession(self.hass).get(
                f"http://{host}/RealTimeData", timeout=HTTP_TIMEOUT
            )
            resp.raise_for_status()
            data = await resp.json(content_type=None)
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError) as err:
            _LOGGER.debug("V2C RealTimeData not read from %s: %s", host, err)
            return {}
        if not isinstance(data, dict):
            return {}
        self._report(data)
        return data

    def _report(self, data: dict[str, Any]) -> None:
        """Keep what the charger said about itself, for the diagnostic sensor."""
        self.reported = {key: data[key] for key in REPORTED_FIELDS if key in data}
        self.reported_at = dt_util.utcnow()

    async def _ensure_settings(self, wanted: dict[str, int]) -> None:
        """Make sure the charger's local API fields have the ``wanted`` values.

        Written in the order given, and only where the charger differs.
        """
        host = self._host
        if not host or not wanted:
            self._power_mode_error = None
            return
        now = time.monotonic()
        if (
            self._confirmed == wanted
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
            self._report(data)
            written = False
            for field, value in wanted.items():
                current = data.get(field)
                if current == value:
                    continue
                written = True
                _LOGGER.debug("V2C %s %s -> %s", field, current, value)
                resp = await session.get(
                    f"http://{host}/write/{field}={value}", timeout=HTTP_TIMEOUT
                )
                resp.raise_for_status()
                body = (await resp.text()).strip()
                if "ERROR" in body.upper():
                    raise ValueError(f"charger answered {body!r}")
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError) as err:
            self._failed_at = now
            self._confirmed = None
            # A timeout has no message of its own.
            reason = str(err) or type(err).__name__
            self._power_mode_error = f"V2C dynamic power mode not set: {reason}"
            _LOGGER.warning("%s (%s)", self._power_mode_error, host)
            return

        self._failed_at = 0.0
        self._confirmed = dict(wanted)
        self._confirmed_at = now
        self._power_mode_error = None
        if written:
            # Show what the charger holds now, not what it held before.
            await self._read_settings()
