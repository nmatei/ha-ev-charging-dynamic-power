"""Decides which plan segment applies and asks the charger adapter for it."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import datetime, time as dt_time, timedelta
import logging
import time
from typing import Any
import uuid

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
    async_track_point_in_utc_time,
    async_track_state_change_event,
    async_track_time_interval,
)
from homeassistant.helpers.storage import Store
from homeassistant.helpers.sun import get_astral_event_date
from homeassistant.util import dt as dt_util

from .chargers import ChargerAdapter, create_adapter
from .chargers.base import float_state, power_watts
from .const import (
    CHARGING_WATTS,
    CONF_CAR_CHARGING_SWITCH,
    CONF_CHARGER_POWER_ENTITY,
    CONF_GRID_POWER_ENTITY,
    CONF_INVERT_GRID,
    CONF_PLUG_ENTITY,
    CONF_SOC_ENTITY,
    DEFAULT_PROFILE_NAME,
    DISABLED_PROFILE_ID,
    DISABLED_PROFILE_NAME,
    DOMAIN,
    GRID_IMPORT_WATTS,
    MAX_PROFILES,
    MODE_OFF,
    SOURCE_GRID,
    SOURCE_SOLAR,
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
    within_hours,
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


MAX_NAME_LENGTH = 40


@dataclass
class Profile:
    """A named charging plan. One profile is active at a time."""

    id: str
    name: str
    plan: list[Segment]

    def as_dict(self) -> dict[str, Any]:
        return {"id": self.id, "name": self.name, "plan": plan_as_dicts(self.plan)}


def _is_disabled_ref(ref: Any) -> bool:
    return str(ref or "").casefold() in (
        DISABLED_PROFILE_ID,
        DISABLED_PROFILE_NAME.casefold(),
    )


class ChargingController:
    """One car + charger pair following the plan of its active profile."""

    def __init__(
        self, hass: HomeAssistant, entry: ConfigEntry, config: dict[str, Any]
    ) -> None:
        self.hass = hass
        self.entry = entry
        self.config: dict[str, Any] = config
        self.adapter: ChargerAdapter = create_adapter(hass, self.config)
        self.profiles: list[Profile] = [
            Profile("default", DEFAULT_PROFILE_NAME, validate_plan(DEFAULT_PLAN))
        ]
        self.active_id = "default"
        # Set while a profile is active for a limited time: the profile to go
        # back to, and when.
        self.revert_to: str | None = None
        self.revert_at: datetime | None = None
        self._revert_unsub: CALLBACK_TYPE | None = None
        self.enabled = True
        # The charger's settings as they were before we took control of it,
        # put back when the instance is disabled.
        self.snapshot: dict[str, Any] | None = None
        # True while the active segment is outside its hours of the day.
        self.outside_hours = False
        # While outside them: the local clock time ("07:30") they start at.
        self.next_start: str | None = None
        self.active_index: int | None = None
        self.status: str = STATUS_WAITING
        # Last battery level read. Kept while the car's sensor is unavailable
        # (and across restarts), so the plan goes on with it; soc_stale says so.
        self.soc: float | None = None
        self.soc_stale = False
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
            self.snapshot = stored.get("snapshot") or None
            soc = stored.get("soc")
            self.soc = float(soc) if isinstance(soc, (int, float)) else None
            self._load_profiles(stored)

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
        # A timed profile whose time ran out while Home Assistant was down
        # is reverted here, before the first evaluation.
        if not await self._arm_revert():
            await self.async_evaluate()

    def _load_profiles(self, stored: dict[str, Any]) -> None:
        """Restore profiles; data saved before profiles existed has one plan."""
        raw_profiles = stored.get("profiles")
        if not isinstance(raw_profiles, list):
            raw_profiles = [
                {"id": "default", "name": DEFAULT_PROFILE_NAME, "plan": stored.get("plan")}
            ]
        profiles: list[Profile] = []
        for raw in raw_profiles:
            try:
                plan = validate_plan(raw.get("plan"))
            except PlanError as err:
                _LOGGER.warning(
                    "Stored plan of profile %r ignored, using the default: %s",
                    raw.get("name"),
                    err,
                )
                plan = validate_plan(DEFAULT_PLAN)
            profiles.append(Profile(str(raw["id"]), str(raw["name"]), plan))
        if not profiles:
            return
        self.profiles = profiles
        ids = {profile.id for profile in profiles}
        active = stored.get("active")
        self.active_id = active if active in ids else profiles[0].id

        revert = stored.get("revert") or {}
        at = dt_util.parse_datetime(revert.get("at") or "")
        if (revert.get("to") in ids | {DISABLED_PROFILE_ID}) and at is not None:
            self.revert_to = revert["to"]
            self.revert_at = dt_util.as_utc(at)

    async def async_stop(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        if self._revert_unsub:
            self._revert_unsub()
            self._revert_unsub = None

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
        revert = None
        if self.revert_to and self.revert_at:
            # The end time is stored, not the remaining time, so a restart
            # neither extends nor loses a timed profile.
            revert = {"to": self.revert_to, "at": self.revert_at.isoformat()}
        await self._store.async_save(
            {
                "enabled": self.enabled,
                "profiles": [profile.as_dict() for profile in self.profiles],
                "active": self.active_id,
                "revert": revert,
                "snapshot": self.snapshot,
                "soc": self.soc,
            }
        )

    # --- public state --------------------------------------------------------

    @property
    def active_profile(self) -> Profile:
        return next(p for p in self.profiles if p.id == self.active_id)

    @property
    def plan(self) -> list[Segment]:
        """Plan being followed: the active profile's."""
        return self.active_profile.plan

    @property
    def current_id(self) -> str:
        """What is selected: a profile, or "disabled"."""
        return self.active_id if self.enabled else DISABLED_PROFILE_ID

    @property
    def state(self) -> str:
        """Charging mode in effect, or why no mode is being applied."""
        if self.active_index is not None:
            if self.outside_hours:
                return MODE_OFF
            return self.plan[self.active_index].mode
        return self.status

    @property
    def power_source(self) -> str | None:
        """What the charger is running on right now: "solar", "grid" or None.

        None when it is not charging, or when either reading is missing.
        Whatever the house imports while the car charges counts as the car
        charging from the grid, since the car is the load that could give way.
        """
        charger = power_watts(self.hass, self.config.get(CONF_CHARGER_POWER_ENTITY))
        grid = power_watts(self.hass, self.config.get(CONF_GRID_POWER_ENTITY))
        if charger is None or grid is None or charger < CHARGING_WATTS:
            return None
        if self.config.get(CONF_INVERT_GRID):
            grid = -grid
        return SOURCE_GRID if grid > GRID_IMPORT_WATTS else SOURCE_SOLAR

    @property
    def target_current(self) -> float | None:
        if self.active_index is None:
            return None
        return self.adapter.target_current

    # --- commands ------------------------------------------------------------

    def _profile(self, ref: str | None) -> Profile:
        """Profile by id or (case-insensitive) name; the active one for None."""
        if ref is None or ref == "":
            return self.active_profile
        for profile in self.profiles:
            if profile.id == ref:
                return profile
        for profile in self.profiles:
            if profile.name.casefold() == str(ref).casefold():
                return profile
        raise HomeAssistantError(f"Unknown charging profile: {ref}")

    def _clean_name(self, name: Any, *, ignore: Profile | None = None) -> str:
        cleaned = " ".join(str(name or "").split())
        if not cleaned:
            raise HomeAssistantError("The profile needs a name")
        if len(cleaned) > MAX_NAME_LENGTH:
            raise HomeAssistantError(
                f"The profile name can have at most {MAX_NAME_LENGTH} characters"
            )
        if _is_disabled_ref(cleaned):
            raise HomeAssistantError(f"{cleaned!r} is reserved")
        for profile in self.profiles:
            if profile is not ignore and profile.name.casefold() == cleaned.casefold():
                raise HomeAssistantError(f"A profile named {cleaned!r} already exists")
        return cleaned

    @staticmethod
    def _validated(raw: Any) -> list[Segment]:
        try:
            return validate_plan(raw)
        except PlanError as err:
            raise HomeAssistantError(str(err)) from err

    async def _changed(self, *, plan_changed: bool) -> None:
        """Persist, and re-evaluate when the plan being followed changed."""
        if plan_changed:
            self.active_index = None  # boundaries moved: no hysteresis carry-over
        await self._save()
        if plan_changed:
            await self.async_evaluate()
        else:
            self._notify()

    async def async_set_plan(self, raw: Any, profile: str | None = None) -> None:
        target = self._profile(profile)
        target.plan = self._validated(raw)
        await self._changed(plan_changed=target.id == self.active_id)

    async def async_add_profile(self, name: Any, raw: Any = None) -> Profile:
        """New profile, starting as a copy of the active plan unless given one."""
        if len(self.profiles) >= MAX_PROFILES:
            raise HomeAssistantError(f"At most {MAX_PROFILES} profiles are supported")
        plan = self._validated(raw) if raw is not None else list(self.plan)
        profile = Profile(uuid.uuid4().hex[:8], self._clean_name(name), plan)
        self.profiles.append(profile)
        await self._changed(plan_changed=False)
        return profile

    async def async_rename_profile(self, profile: str, name: Any) -> None:
        target = self._profile(profile)
        target.name = self._clean_name(name, ignore=target)
        await self._changed(plan_changed=False)

    async def async_remove_profile(self, profile: str) -> None:
        target = self._profile(profile)
        if len(self.profiles) <= 1:
            raise HomeAssistantError("The last profile cannot be removed")
        self.profiles.remove(target)
        was_active = target.id == self.active_id
        if was_active:
            # Fall back to where a timed activation would have returned to.
            ids = {p.id for p in self.profiles}
            self.active_id = (
                self.revert_to if self.revert_to in ids else self.profiles[0].id
            )
        if was_active or self.revert_to == target.id:
            self._clear_revert()
        await self._changed(plan_changed=was_active)

    async def async_select_profile(
        self, profile: str, hours: float | None = None
    ) -> None:
        """Activate a profile, for good or for ``hours`` and then go back.

        "Disabled" can be selected like a profile: the integration then lets
        go of the charger, optionally only for a while.
        """
        target = (
            DISABLED_PROFILE_ID
            if _is_disabled_ref(profile)
            else self._profile(profile).id
        )
        # While a timed selection is running, "back" stays what it will
        # return to, however many timed switches are stacked on top.
        base = self.revert_to or self.current_id
        self._clear_revert()
        if hours and base != target:
            self.revert_to = base
            self.revert_at = dt_util.utcnow() + timedelta(hours=float(hours))
        changed = await self._activate(target)
        await self._arm_revert()
        await self._changed(plan_changed=changed)

    async def _activate(self, target: str) -> bool:
        """Make ``target`` (a profile id or "disabled") current. True if it changed."""
        if target == DISABLED_PROFILE_ID:
            if not self.enabled:
                return False
            self.enabled = False
            # Under the lock, so an evaluation already running cannot write
            # to the charger after its settings were put back.
            async with self._lock:
                try:
                    await self.adapter.async_restore(self.snapshot)
                except HomeAssistantError as err:
                    self.adapter.last_error = f"Charger settings not restored: {err}"
                    _LOGGER.warning("%s: %s", self.entry.title, err)
                self.snapshot = None
            return True

        changed = target != self.active_id or not self.enabled
        if not self.enabled:
            # One charger can only follow one plan at a time. The others let
            # go first, so the snapshot below sees the charger's own settings.
            for other in self._charger_in_use():
                await other.async_set_enabled(False)
            async with self._lock:
                self.snapshot = await self.adapter.async_snapshot()
            self.enabled = True
        self.active_id = target
        return changed

    def _clear_revert(self) -> None:
        self.revert_to = None
        self.revert_at = None
        if self._revert_unsub:
            self._revert_unsub()
            self._revert_unsub = None

    async def _arm_revert(self) -> bool:
        """Schedule the return to the previous profile. True if it ran now."""
        if self._revert_unsub:
            self._revert_unsub()
            self._revert_unsub = None
        if not self.revert_to or not self.revert_at:
            return False
        if self.revert_at <= dt_util.utcnow():
            await self._revert()
            return True
        self._revert_unsub = async_track_point_in_utc_time(
            self.hass, self._handle_revert, self.revert_at
        )
        return False

    async def _handle_revert(self, _now: datetime) -> None:
        self._revert_unsub = None
        await self._revert()

    async def _revert(self) -> None:
        target = self.revert_to
        self._clear_revert()
        if target not in {p.id for p in self.profiles} | {DISABLED_PROFILE_ID}:
            await self._save()
            return
        _LOGGER.info("%s: timed profile ended", self.entry.title)
        await self._activate(target)
        await self._changed(plan_changed=True)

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
        """The on/off switch: the same as selecting "Disabled" or leaving it."""
        await self.async_select_profile(
            self.active_id if enabled else DISABLED_PROFILE_ID
        )

    @property
    def selectable(self) -> list[str]:
        """Names that can be selected: every profile, then "Disabled"."""
        return [*(p.name for p in self.profiles), DISABLED_PROFILE_NAME]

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
        self.soc_stale = soc is None and self.soc is not None
        if soc is None:
            # Car sensor unavailable: go on with the last level it reported.
            soc = self.soc
        elif soc != self.soc:
            self.soc = soc
            await self._save()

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
        self.outside_hours = not self._within_hours(segment)
        self.next_start = self._start_time(segment) if self.outside_hours else None
        if self.outside_hours:
            # Outside its hours a segment means "do not charge".
            segment = replace(segment, mode=MODE_OFF)
        await self.adapter.async_apply(segment)
        await self._start_car_if_needed(segment)

    def _within_hours(self, segment: Segment) -> bool:
        if segment.start is None:
            return True
        now = dt_util.now()
        return within_hours(
            segment,
            now.time(),
            self._sun_time("sunrise", now),
            self._sun_time("sunset", now),
        )

    def _start_time(self, segment: Segment) -> str | None:
        """When the segment's hours begin, as a clock time; sun events resolved."""
        if segment.start in ("sunrise", "sunset"):
            moment = self._sun_time(segment.start, dt_util.now())
            return moment.strftime("%H:%M") if moment else None
        return segment.start

    def _sun_time(self, event: str, now: datetime) -> dt_time | None:
        """Local clock time of today's sunrise or sunset, if there is one."""
        moment = get_astral_event_date(self.hass, event, now.date())
        return dt_util.as_local(moment).time() if moment else None

    def _idle(self, status: str) -> None:
        self.active_index = None
        self.outside_hours = False
        self.next_start = None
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

