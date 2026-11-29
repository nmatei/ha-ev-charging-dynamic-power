"""Charger schedule mode, hours of the day per range, and "Disabled"."""

from __future__ import annotations

from datetime import datetime, time, timedelta
from unittest.mock import patch

import pytest
from pytest_homeassistant_custom_component.common import async_fire_time_changed

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util

from custom_components.ev_charging_dynamic_power.const import DOMAIN
from custom_components.ev_charging_dynamic_power.plan import (
    PlanError,
    Segment,
    plan_as_dicts,
    validate_plan,
    within_hours,
)

from .conftest import Calls, setup_entry
from .test_profiles import MODE, SELECT, attrs, call
from .test_v2c import (
    CONFIG,
    DYNAMIC,
    INTENSITY,
    MIN_INTENSITY,
    PAUSE,
    SOC,
    charger_states,
    mock_charger,
    writes,
)

SWITCH = "switch.car_follow_charging_plan"
CONTROLLER = "custom_components.ev_charging_dynamic_power.controller"
SUNRISE, SUNSET = time(7, 40), time(16, 50)


# --- pure window logic --------------------------------------------------------


def seg(start, end) -> Segment:
    return Segment(to=100, mode="pv_min", start=start, end=end)


@pytest.mark.parametrize(
    ("start", "end", "now", "expected"),
    [
        (None, None, time(3, 0), True),
        ("07:00", "21:00", time(6, 59), False),
        ("07:00", "21:00", time(7, 0), True),
        ("07:00", "21:00", time(20, 59), True),
        ("07:00", "21:00", time(21, 0), False),
        # Past midnight.
        ("22:00", "06:00", time(23, 0), True),
        ("22:00", "06:00", time(5, 59), True),
        ("22:00", "06:00", time(6, 0), False),
        ("22:00", "06:00", time(12, 0), False),
        # Sun.
        ("sunrise", "sunset", time(7, 39), False),
        ("sunrise", "sunset", time(7, 40), True),
        ("sunrise", "sunset", time(16, 49), True),
        ("sunrise", "sunset", time(16, 50), False),
        ("sunset", "sunrise", time(20, 0), True),
        ("sunset", "sunrise", time(12, 0), False),
        ("sunrise", "21:00", time(18, 0), True),
        ("06:00", "sunset", time(18, 0), False),
    ],
)
def test_within_hours(start, end, now, expected):
    assert within_hours(seg(start, end), now, SUNRISE, SUNSET) is expected


def test_window_needing_a_sun_that_does_not_rise_counts_as_open():
    assert within_hours(seg("sunrise", "sunset"), time(3, 0), None, None) is True
    assert within_hours(seg("07:00", "21:00"), time(3, 0), None, None) is False


def test_hours_round_trip_and_are_dropped_where_meaningless():
    plan = validate_plan(
        [
            {"to": 50, "mode": "pv_min", "min_current": 6, "start": "07:00", "end": "sunset"},
            {"to": 70, "mode": "schedule", "start": "07:00", "end": "21:00"},
            {"to": 90, "mode": "off", "start": "07:00", "end": "21:00"},
            {"to": 100, "mode": "fast", "start": "", "end": None},
        ]
    )
    assert plan_as_dicts(plan) == [
        {"to": 50, "mode": "pv_min", "min_current": 6, "start": "07:00", "end": "sunset"},
        {"to": 70, "mode": "schedule"},
        {"to": 90, "mode": "off"},
        {"to": 100, "mode": "fast"},
    ]


@pytest.mark.parametrize(
    "hours",
    [
        {"start": "07:00"},
        {"end": "21:00"},
        {"start": "7:00", "end": "21:00"},
        {"start": "24:00", "end": "21:00"},
        {"start": "07:60", "end": "21:00"},
        {"start": "noon", "end": "21:00"},
        {"start": "07:00", "end": "07:00"},
        {"start": "sunset", "end": "sunset"},
        {"start": 7, "end": 21},
    ],
)
def test_invalid_hours_are_rejected(hours):
    with pytest.raises(PlanError):
        validate_plan([{"to": 100, "mode": "fast", **hours}])


# --- hours, end to end --------------------------------------------------------


def at(hour: int, minute: int = 0):
    """Freeze the controller's idea of local time."""
    now = dt_util.now().replace(hour=hour, minute=minute, second=0, microsecond=0)
    return patch(f"{CONTROLLER}.dt_util.now", return_value=now)


async def tick(hass: HomeAssistant) -> None:
    for controller in hass.data[DOMAIN].values():
        await controller.async_evaluate()
    await hass.async_block_till_done()


async def test_range_only_charges_inside_its_hours(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 2)
    charger_states(hass, 50)
    with at(12):
        await setup_entry(hass, CONFIG)
        plan = [{"to": 100, "mode": "pv_min", "min_current": 8, "start": "07:00", "end": "21:00"}]
        await call(hass, "set_plan", plan=plan)
    assert hass.states.get(MODE).state == "pv_min"
    assert attrs(hass)["outside_hours"] is False
    assert hass.states.get(PAUSE).state == "off"
    assert hass.states.get(MIN_INTENSITY).state == "8.0"

    # 21:00: the range is still the active one, but it does not charge.
    with at(21):
        await tick(hass)
    assert hass.states.get(MODE).state == "off"
    assert attrs(hass)["outside_hours"] is True
    assert attrs(hass)["next_start"] == "07:00"
    assert attrs(hass)["active_segment"] == 0
    assert hass.states.get(PAUSE).state == "on"

    # 07:00 next morning: back on, by itself.
    with at(7):
        await tick(hass)
    assert hass.states.get(MODE).state == "pv_min"
    assert attrs(hass)["next_start"] is None
    assert hass.states.get(PAUSE).state == "off"


async def test_sunrise_to_sunset_window(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 2)
    charger_states(hass, 50)

    def sun(_hass, event, _date):
        local = SUNRISE if event == "sunrise" else SUNSET
        return dt_util.as_utc(datetime.combine(dt_util.now().date(), local, dt_util.now().tzinfo))

    with patch(f"{CONTROLLER}.get_astral_event_date", side_effect=sun):
        with at(12):
            await setup_entry(hass, CONFIG)
            await call(
                hass,
                "set_plan",
                plan=[{"to": 100, "mode": "fast", "start": "sunrise", "end": "sunset"}],
            )
        assert hass.states.get(MODE).state == "fast"
        with at(17):
            await tick(hass)
        assert hass.states.get(MODE).state == "off"
        assert hass.states.get(PAUSE).state == "on"
        # The sun event is reported as the clock time it falls on.
        assert attrs(hass)["next_start"] == "07:40"
        with at(7, 45):
            await tick(hass)
        assert hass.states.get(MODE).state == "fast"


# --- charger schedule mode ----------------------------------------------------


async def test_schedule_mode_hands_the_v2c_back_to_its_own_schedule(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 2)
    charger_states(hass, 50)
    hass.states.async_set(DYNAMIC, "off")
    hass.states.async_set(PAUSE, "on")
    await setup_entry(hass, CONFIG)
    assert attrs(hass)["supports_schedule"] is True
    calls.clear()

    await call(hass, "set_plan", plan=[{"to": 100, "mode": "schedule"}])
    assert hass.states.get(MODE).state == "schedule"
    # "Timed power": the profiles configured in the V2C app decide.
    assert writes(aioclient_mock)[-1] == "DynamicPowerMode=0"
    assert hass.states.get(DYNAMIC).state == "on"
    assert hass.states.get(PAUSE).state == "off"
    # The currents are the charger's business in this mode.
    assert calls.for_entity(INTENSITY) == []
    assert calls.for_entity(MIN_INTENSITY) == []
    assert hass.states.get("sensor.car_target_current").state == "unknown"


async def test_other_chargers_do_not_offer_a_schedule(
    hass: HomeAssistant, calls: Calls
) -> None:
    from .test_calculated import LIMIT, SWITCH as CHARGER_SWITCH, make_rig

    rig = await make_rig(hass, 50)
    assert attrs(hass)["supports_schedule"] is False
    # A plan that carries the mode anyway leaves the charger to itself.
    await call(hass, "set_plan", plan=[{"to": 100, "mode": "schedule"}])
    calls.clear()
    await rig.step(house=-5000)
    assert calls.for_entity(LIMIT) == [] and calls.for_entity(CHARGER_SWITCH) == []


# --- "Disabled" ---------------------------------------------------------------


async def start_v2c(hass, aioclient_mock, *, mode=0, soc=20):
    """A charger on its own schedule, 16 A, min 6 A, modulating, not paused."""
    mock_charger(aioclient_mock, mode)
    charger_states(hass, soc)
    return await setup_entry(hass, CONFIG)


async def disable_then_enable(hass: HomeAssistant) -> None:
    await call(hass, "select_profile", profile="Disabled")
    await call(hass, "select_profile", profile="Default")


async def test_disabled_is_selectable_like_a_profile(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    await start_v2c(hass, aioclient_mock)
    default_id = attrs(hass)["active_profile"]
    assert hass.states.get(SELECT).attributes["options"] == ["Default", "Disabled"]

    await call(hass, "select_profile", profile="disabled")
    a = attrs(hass)
    assert hass.states.get(MODE).state == "disabled"
    assert a["active_profile"] == "disabled"
    assert a["last_profile"] == default_id
    assert hass.states.get(SELECT).state == "Disabled"
    assert hass.states.get(SWITCH).state == "off"
    # It is not a stored profile.
    assert [p["name"] for p in a["profiles"]] == ["Default"]

    await hass.services.async_call(
        "select", "select_option", {"entity_id": SELECT, "option": "Default"}, blocking=True
    )
    await hass.async_block_till_done()
    assert hass.states.get(MODE).state == "fast"
    assert hass.states.get(SWITCH).state == "on"

    # The switch is the same thing under another name.
    await hass.services.async_call("switch", "turn_off", {"entity_id": SWITCH}, blocking=True)
    await hass.async_block_till_done()
    assert hass.states.get(SELECT).state == "Disabled"
    await hass.services.async_call("switch", "turn_on", {"entity_id": SWITCH}, blocking=True)
    await hass.async_block_till_done()
    assert hass.states.get(SELECT).state == "Default"


async def test_disabling_puts_the_charger_settings_back(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    await start_v2c(hass, aioclient_mock, soc=45)
    # Start from a known "before": taken when the instance is switched on.
    await call(hass, "select_profile", profile="Disabled")
    hass.states.async_set(DYNAMIC, "on")
    hass.states.async_set(PAUSE, "off")
    hass.states.async_set(INTENSITY, "16", {"min": 6, "max": 32})
    hass.states.async_set(MIN_INTENSITY, "6", {"min": 6, "max": 32})
    aioclient_mock.clear_requests()
    mock_charger(aioclient_mock, 0)

    await call(hass, "select_profile", profile="Default")  # 45 % -> PV + min 8 A
    assert hass.states.get(MIN_INTENSITY).state == "8.0"
    assert writes(aioclient_mock) == ["DynamicPowerMode=2"]

    hass.states.async_set(SOC, "20")  # fast: modulation off, 32 A
    await hass.async_block_till_done()
    assert hass.states.get(DYNAMIC).state == "off"
    assert hass.states.get(INTENSITY).state == "32.0"

    aioclient_mock.clear_requests()
    mock_charger(aioclient_mock, 2)
    await call(hass, "select_profile", profile="Disabled")
    assert hass.states.get(DYNAMIC).state == "on"
    assert hass.states.get(PAUSE).state == "off"
    assert hass.states.get(INTENSITY).state == "16.0"
    assert hass.states.get(MIN_INTENSITY).state == "6.0"
    assert writes(aioclient_mock) == ["DynamicPowerMode=0"]

    # And then it is left alone.
    calls.clear()
    hass.states.async_set(SOC, "95")
    await hass.async_block_till_done()
    await tick(hass)
    assert calls.log == []


async def test_instance_running_before_snapshots_existed_restores_the_app_schedule(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    # Enabled since before this feature: nothing was recorded.
    await start_v2c(hass, aioclient_mock, mode=2, soc=45)
    calls.clear()
    await call(hass, "select_profile", profile="Disabled")
    assert writes(aioclient_mock)[-1] == "DynamicPowerMode=0"
    # Entities are not guessed at.
    assert calls.log == []


async def test_snapshot_survives_a_restart(
    hass: HomeAssistant, calls: Calls, aioclient_mock, hass_storage
) -> None:
    entry = await start_v2c(hass, aioclient_mock, soc=45)
    await call(hass, "select_profile", profile="Disabled")
    hass.states.async_set(MIN_INTENSITY, "10", {"min": 6, "max": 32})
    await call(hass, "select_profile", profile="Default")
    stored = hass_storage[f"{DOMAIN}.{entry.entry_id}"]["data"]["snapshot"]
    assert stored["power_mode"] == 0 and stored["states"][MIN_INTENSITY] == "10"

    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert hass.states.get(MIN_INTENSITY).state == "8.0"
    await call(hass, "select_profile", profile="Disabled")
    assert hass.states.get(MIN_INTENSITY).state == "10.0"


async def test_disabled_for_a_while_then_back_to_the_profile(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    await start_v2c(hass, aioclient_mock)
    default_id = attrs(hass)["active_profile"]
    before = dt_util.utcnow()
    await call(hass, "select_profile", profile="Disabled", hours=2)
    assert hass.states.get(MODE).state == "disabled"
    assert attrs(hass)["revert_to"] == default_id

    async_fire_time_changed(hass, before + timedelta(hours=2, seconds=5))
    await hass.async_block_till_done()
    assert hass.states.get(MODE).state == "fast"
    assert attrs(hass)["active_profile"] == default_id
    assert attrs(hass)["revert_at"] is None


async def test_profile_for_a_while_then_back_to_disabled(
    hass: HomeAssistant, calls: Calls, aioclient_mock, hass_storage
) -> None:
    entry = await start_v2c(hass, aioclient_mock)
    await call(hass, "select_profile", profile="Disabled")
    hass.states.async_set(DYNAMIC, "on")  # as the owner left the charger
    before = dt_util.utcnow()
    await call(hass, "select_profile", profile="Default", hours=1)
    assert hass.states.get(MODE).state == "fast"
    assert hass.states.get(DYNAMIC).state == "off"
    assert attrs(hass)["revert_to"] == "disabled"
    assert hass_storage[f"{DOMAIN}.{entry.entry_id}"]["data"]["revert"]["to"] == "disabled"

    # Survives a restart, then lets go again.
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert attrs(hass)["revert_to"] == "disabled"
    async_fire_time_changed(hass, before + timedelta(hours=1, seconds=5))
    await hass.async_block_till_done()
    assert hass.states.get(MODE).state == "disabled"
    assert hass.states.get(DYNAMIC).state == "on"


async def test_profiles_can_be_edited_while_disabled(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    await start_v2c(hass, aioclient_mock)
    await call(hass, "select_profile", profile="Disabled")
    calls.clear()
    plan = [{"to": 100, "mode": "off"}]
    await call(hass, "set_plan", plan=plan)
    assert attrs(hass)["plan"] == plan
    assert hass.states.get(MODE).state == "disabled"
    assert calls.log == []
    with pytest.raises(HomeAssistantError):
        await call(hass, "set_plan", profile="Disabled", plan=plan)
