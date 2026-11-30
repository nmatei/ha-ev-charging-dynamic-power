"""Charging plan: battery-level segments, each with a charging mode.

Pure logic, no Home Assistant imports, so it can be unit tested on its own.

A plan is an ordered list of contiguous segments covering 0-100 % of the car
battery. Each segment is described by where it ends (``to``); it starts where
the previous one ends. A battery level equal to a boundary belongs to the
segment that starts there, and 100 % belongs to the last segment.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import time
import re
from typing import Any

from .const import (
    GRID_ALLOWANCE_MAX,
    MAX_CURRENT,
    MIN_CURRENT,
    MODE_FAST,
    MODE_OFF,
    MODE_PV_MIN,
    MODE_PV_ONLY,
    MODE_SCHEDULE,
    MODES,
    SOC_HYSTERESIS,
    SUNRISE,
    SUNSET,
)

_CLOCK_RE = re.compile(r"([01]\d|2[0-3]):([0-5]\d)")

MAX_SEGMENTS = 10


class PlanError(ValueError):
    """The plan is not valid."""


@dataclass(frozen=True)
class Segment:
    """One battery-level interval and how to charge inside it."""

    to: int
    mode: str
    current: int | None = None  # fixed / maximum current (fast, grid_pv)
    min_current: int | None = None  # guaranteed current (pv_min)
    charge_mode: str | None = None  # option of the charger's charge-mode select
    # Hours of the day the mode applies in; outside them the car does not
    # charge. Both set or both None (all day). "HH:MM", "sunrise" or "sunset".
    start: str | None = None
    end: str | None = None
    # PV modes: watts the regulation may take from the grid (negative: must
    # leave as export). None means 0.
    grid_allowance: int | None = None

    def as_dict(self) -> dict[str, Any]:
        data: dict[str, Any] = {"to": self.to, "mode": self.mode}
        if self.current is not None:
            data["current"] = self.current
        if self.min_current is not None:
            data["min_current"] = self.min_current
        if self.charge_mode is not None:
            data["charge_mode"] = self.charge_mode
        if self.start is not None and self.end is not None:
            data["start"] = self.start
            data["end"] = self.end
        if self.grid_allowance is not None:
            data["grid_allowance"] = self.grid_allowance
        return data


DEFAULT_PLAN: list[dict[str, Any]] = [
    {"to": 30, "mode": MODE_FAST},
    {"to": 60, "mode": MODE_PV_MIN, "min_current": 8},
    {"to": 80, "mode": MODE_PV_MIN, "min_current": 6},
    {"to": 90, "mode": MODE_PV_ONLY},
    {"to": 100, "mode": MODE_OFF},
]


def _as_int(value: Any, what: str) -> int:
    if isinstance(value, bool):
        raise PlanError(f"{what} must be a whole number")
    try:
        number = float(value)
    except (TypeError, ValueError) as err:
        raise PlanError(f"{what} must be a whole number") from err
    if number != int(number):
        raise PlanError(f"{what} must be a whole number")
    return int(number)


def _current(raw: dict[str, Any], key: str, index: int) -> int | None:
    value = raw.get(key)
    if value is None or value == "":
        return None
    amps = _as_int(value, f"Segment {index + 1}: {key}")
    if not MIN_CURRENT <= amps <= MAX_CURRENT:
        raise PlanError(
            f"Segment {index + 1}: {key} must be between "
            f"{MIN_CURRENT} and {MAX_CURRENT} A"
        )
    return amps


def _charge_mode(raw: dict[str, Any], index: int) -> str | None:
    value = raw.get("charge_mode")
    if value is None or value == "":
        return None
    if not isinstance(value, str) or len(value) > 50:
        raise PlanError(f"Segment {index + 1}: charge_mode must be a short text")
    return value


def _grid_allowance(raw: dict[str, Any], mode: str, index: int) -> int | None:
    value = raw.get("grid_allowance")
    # Only the PV modes regulate against the grid; elsewhere it means nothing.
    if value is None or value == "" or mode not in (MODE_PV_MIN, MODE_PV_ONLY):
        return None
    watts = _as_int(value, f"Segment {index + 1}: grid_allowance")
    if abs(watts) > GRID_ALLOWANCE_MAX:
        raise PlanError(
            f"Segment {index + 1}: grid_allowance must be between "
            f"-{GRID_ALLOWANCE_MAX} and {GRID_ALLOWANCE_MAX} W"
        )
    return watts or None


def _moment(value: Any, what: str) -> str:
    if value in (SUNRISE, SUNSET):
        return value
    if isinstance(value, str) and _CLOCK_RE.fullmatch(value):
        return value
    raise PlanError(f'{what} must be a time like "07:30", "sunrise" or "sunset"')


def _hours(raw: dict[str, Any], mode: str, index: int) -> dict[str, str | None]:
    start, end = raw.get("start") or None, raw.get("end") or None
    # "No charging" and the charger's own schedule have no hours of ours.
    if mode in (MODE_OFF, MODE_SCHEDULE) or (start is None and end is None):
        return {"start": None, "end": None}
    if start is None or end is None:
        raise PlanError(f"Segment {index + 1}: set both start and end, or neither")
    start = _moment(start, f"Segment {index + 1}: start")
    end = _moment(end, f"Segment {index + 1}: end")
    if start == end:
        raise PlanError(f"Segment {index + 1}: start and end must differ")
    return {"start": start, "end": end}


def within_hours(
    segment: Segment, now: time, sunrise: time | None, sunset: time | None
) -> bool:
    """Whether ``now`` is inside the segment's hours (always, if it has none).

    A window whose end is earlier than its start runs past midnight. When the
    sun does not rise or set today (``None``), a window that needs it counts
    as open: charging is the safer side to err on than a car left empty.
    """
    if segment.start is None or segment.end is None:
        return True
    moments: list[time] = []
    for value in (segment.start, segment.end):
        if value == SUNRISE:
            resolved = sunrise
        elif value == SUNSET:
            resolved = sunset
        else:
            hour, minute = value.split(":")
            resolved = time(int(hour), int(minute))
        if resolved is None:
            return True
        moments.append(resolved)
    start, end = moments
    if start <= end:
        return start <= now < end
    return now >= start or now < end


def validate_plan(raw: Any) -> list[Segment]:
    """Turn user input into a list of segments, or raise PlanError."""
    if not isinstance(raw, list) or not raw:
        raise PlanError("The plan must be a non-empty list of segments")
    if len(raw) > MAX_SEGMENTS:
        raise PlanError(f"The plan can have at most {MAX_SEGMENTS} segments")

    segments: list[Segment] = []
    previous_to = 0
    for index, item in enumerate(raw):
        if not isinstance(item, dict):
            raise PlanError(f"Segment {index + 1} must be an object")
        to = _as_int(item.get("to"), f"Segment {index + 1}: 'to'")
        if to <= previous_to:
            raise PlanError(
                f"Segment {index + 1}: 'to' ({to}) must be above {previous_to}"
            )
        if to > 100:
            raise PlanError(f"Segment {index + 1}: 'to' cannot exceed 100")
        mode = item.get("mode")
        if mode not in MODES:
            raise PlanError(f"Segment {index + 1}: unknown mode {mode!r}")
        segments.append(
            Segment(
                to=to,
                mode=mode,
                current=_current(item, "current", index),
                min_current=_current(item, "min_current", index),
                charge_mode=_charge_mode(item, index),
                grid_allowance=_grid_allowance(item, mode, index),
                **_hours(item, mode, index),
            )
        )
        previous_to = to

    if previous_to != 100:
        raise PlanError("The last segment must end at 100")
    return segments


def segment_start(plan: list[Segment], index: int) -> int:
    """Battery level where segment ``index`` starts."""
    return plan[index - 1].to if index > 0 else 0


def segment_index_for_soc(
    plan: list[Segment],
    soc: float,
    previous_index: int | None = None,
    hysteresis: float = SOC_HYSTERESIS,
) -> int:
    """Index of the segment that applies at battery level ``soc``.

    Moving up is immediate. Falling back to the segment just below the
    previous one only happens once the level is ``hysteresis`` under the
    boundary, so a level hovering on a boundary does not flip modes.
    """
    index = len(plan) - 1
    for i, segment in enumerate(plan):
        if soc < segment.to:
            index = i
            break

    if (
        previous_index is not None
        and 0 < previous_index < len(plan)
        and index == previous_index - 1
        and soc >= segment_start(plan, previous_index) - hysteresis
    ):
        return previous_index
    return index


def plan_as_dicts(plan: list[Segment]) -> list[dict[str, Any]]:
    return [segment.as_dict() for segment in plan]


__all__ = [
    "DEFAULT_PLAN",
    "PlanError",
    "Segment",
    "plan_as_dicts",
    "segment_index_for_soc",
    "segment_start",
    "validate_plan",
    "within_hours",
]
