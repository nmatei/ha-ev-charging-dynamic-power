"""Solar surplus measured at the grid connection, for adapters that regulate.

Pure bookkeeping: the adapter says what the charger draws and what time it
is, and gets back the current the car could take.
"""

from __future__ import annotations

from collections import deque
from collections.abc import Callable

from homeassistant.core import HomeAssistant

from ..const import DEFAULT_VOLTAGE
from .base import power_watts

# Surplus is averaged over this window to ride out clouds and kettles.
AVERAGE_SECONDS = 30
# Minimum time between two current changes while regulating.
ADJUST_SECONDS = 10


class SurplusMeter:
    """Averaged current available to the car without importing."""

    def __init__(
        self,
        hass: HomeAssistant,
        grid_entity: str | None,
        invert: bool,
        charger_watts: Callable[[], float],
    ) -> None:
        self._hass = hass
        self._grid = grid_entity
        self._invert = invert
        self._charger_watts = charger_watts
        self._samples: deque[tuple[float, float]] = deque()
        self._last_adjust = 0.0

    def clear(self) -> None:
        self._samples.clear()

    def amps(self, now: float, phases: int, allowance: int = 0) -> float | None:
        """Current the car could draw, or None without a grid reading.

        ``allowance`` (W) is what may come from the grid on top of the
        surplus; negative keeps that much as export. It is added after
        averaging, so changing it takes effect at once.
        """
        grid = power_watts(self._hass, self._grid)
        if grid is None:
            return None
        if self._invert:
            grid = -grid
        self._samples.append((now, self._charger_watts() - grid))
        while self._samples and now - self._samples[0][0] > AVERAGE_SECONDS:
            self._samples.popleft()
        watts = sum(value for _, value in self._samples) / len(self._samples)
        return (watts + allowance) / (DEFAULT_VOLTAGE * phases)

    def rate_limited(self, now: float) -> bool:
        return now - self._last_adjust < ADJUST_SECONDS

    def adjusted(self, now: float) -> None:
        self._last_adjust = now
