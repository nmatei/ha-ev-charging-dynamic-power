"""Profiles, timed activation and per-range charge mode."""

from __future__ import annotations

from datetime import timedelta

import pytest
from pytest_homeassistant_custom_component.common import async_fire_time_changed

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util

from custom_components.ev_charging_dynamic_power.const import DOMAIN

from .conftest import Calls, setup_entry
from .test_v2c import (
    CONFIG,
    DYNAMIC,
    INTENSITY,
    PAUSE,
    charger_states,
    mock_charger,
)

MODE = "sensor.car_charging_mode"
SELECT = "select.car_charging_profile"
CHARGE_MODE = "select.evse_charge_mode"
FAST = [{"to": 100, "mode": "fast"}]


async def call(hass: HomeAssistant, service: str, **data) -> None:
    await hass.services.async_call(
        DOMAIN, service, {"entity_id": MODE, **data}, blocking=True
    )
    await hass.async_block_till_done()


def attrs(hass: HomeAssistant) -> dict:
    return hass.states.get(MODE).attributes


def names(hass: HomeAssistant) -> list[str]:
    return [p["name"] for p in attrs(hass)["profiles"]]


async def start(hass: HomeAssistant, aioclient_mock, soc=95, config=CONFIG):
    mock_charger(aioclient_mock, 2)
    charger_states(hass, soc)
    return await setup_entry(hass, config)


async def test_starts_with_one_default_profile(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    await start(hass, aioclient_mock)
    a = attrs(hass)
    assert names(hass) == ["Default"]
    assert a["active_profile"] == a["profiles"][0]["id"]
    assert a["profiles"][0]["plan"] == a["plan"]
    assert a["revert_at"] is None
    assert hass.states.get(SELECT).state == "Default"


async def test_profile_can_be_edited_without_being_active(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    await start(hass, aioclient_mock)  # 95 % -> "off" in the default plan
    assert hass.states.get(PAUSE).state == "on"
    calls.clear()

    await call(hass, "add_profile", name="  Fast to   100 ")
    assert names(hass) == ["Default", "Fast to 100"]
    # A new profile starts as a copy of the active plan.
    assert attrs(hass)["profiles"][1]["plan"] == attrs(hass)["plan"]

    await call(hass, "set_plan", profile="fast to 100", plan=FAST)
    assert attrs(hass)["profiles"][1]["plan"] == FAST
    # The active plan and the charger are untouched.
    assert len(attrs(hass)["plan"]) == 5
    assert hass.states.get(MODE).state == "off"
    assert calls.log == []


async def test_selecting_a_profile_applies_its_plan(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    await start(hass, aioclient_mock)
    await call(hass, "add_profile", name="Fast to 100", plan=FAST)
    await call(hass, "select_profile", profile="Fast to 100")
    assert hass.states.get(MODE).state == "fast"
    assert hass.states.get(PAUSE).state == "off"
    assert hass.states.get(DYNAMIC).state == "off"
    assert hass.states.get(INTENSITY).state == "32.0"
    assert attrs(hass)["plan"] == FAST
    assert attrs(hass)["revert_at"] is None
    assert hass.states.get(SELECT).state == "Fast to 100"

    # The select entity switches too, with no time limit.
    await hass.services.async_call(
        "select", "select_option", {"entity_id": SELECT, "option": "Default"}, blocking=True
    )
    await hass.async_block_till_done()
    assert hass.states.get(MODE).state == "off"
    assert hass.states.get(PAUSE).state == "on"


async def test_timed_profile_goes_back_to_the_previous_one(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    await start(hass, aioclient_mock)
    default_id = attrs(hass)["active_profile"]
    await call(hass, "add_profile", name="Fast to 100", plan=FAST)

    before = dt_util.utcnow()
    await call(hass, "select_profile", profile="Fast to 100", hours=2)
    a = attrs(hass)
    assert hass.states.get(MODE).state == "fast"
    assert a["revert_to"] == default_id
    ends = dt_util.parse_datetime(a["revert_at"])
    assert timedelta(hours=1, minutes=59) < ends - before < timedelta(hours=2, minutes=1)

    # Not yet...
    async_fire_time_changed(hass, before + timedelta(hours=1, minutes=59))
    await hass.async_block_till_done()
    assert hass.states.get(MODE).state == "fast"

    # ...and now.
    async_fire_time_changed(hass, before + timedelta(hours=2, seconds=5))
    await hass.async_block_till_done()
    a = attrs(hass)
    assert a["active_profile"] == default_id
    assert a["revert_at"] is None and a["revert_to"] is None
    assert hass.states.get(MODE).state == "off"
    assert hass.states.get(PAUSE).state == "on"


async def test_timed_profile_survives_a_restart(
    hass: HomeAssistant, calls: Calls, aioclient_mock, hass_storage
) -> None:
    entry = await start(hass, aioclient_mock)
    default_id = attrs(hass)["active_profile"]
    await call(hass, "add_profile", name="Fast to 100", plan=FAST)
    await call(hass, "select_profile", profile="Fast to 100", hours=4)
    ends = attrs(hass)["revert_at"]

    # The end time itself is on disk.
    assert hass_storage[f"{DOMAIN}.{entry.entry_id}"]["data"]["revert"] == {
        "to": default_id,
        "at": ends,
    }

    # Restart part-way: still on the timed profile, same end time.
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert hass.states.get(MODE).state == "fast"
    assert attrs(hass)["revert_at"] == ends

    async_fire_time_changed(hass, dt_util.parse_datetime(ends) + timedelta(seconds=5))
    await hass.async_block_till_done()
    assert attrs(hass)["active_profile"] == default_id


async def test_timer_that_ran_out_while_down_reverts_at_startup(
    hass: HomeAssistant, calls: Calls, aioclient_mock, hass_storage
) -> None:
    entry = await start(hass, aioclient_mock)
    default_id = attrs(hass)["active_profile"]
    await call(hass, "add_profile", name="Fast to 100", plan=FAST)
    await call(hass, "select_profile", profile="Fast to 100", hours=1)

    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    stored = hass_storage[f"{DOMAIN}.{entry.entry_id}"]["data"]
    stored["revert"]["at"] = (dt_util.utcnow() - timedelta(minutes=10)).isoformat()

    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    a = attrs(hass)
    assert a["active_profile"] == default_id
    assert a["revert_at"] is None
    assert hass.states.get(MODE).state == "off"


async def test_stacked_timed_switches_return_to_the_original_profile(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    await start(hass, aioclient_mock)
    default_id = attrs(hass)["active_profile"]
    await call(hass, "add_profile", name="A", plan=FAST)
    await call(hass, "add_profile", name="B", plan=FAST)
    await call(hass, "select_profile", profile="A", hours=1)
    await call(hass, "select_profile", profile="B", hours=1)
    assert attrs(hass)["revert_to"] == default_id

    # Choosing a profile with no time limit cancels the countdown.
    await call(hass, "select_profile", profile="B")
    assert attrs(hass)["revert_at"] is None
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(hours=3))
    await hass.async_block_till_done()
    assert hass.states.get(SELECT).state == "B"

    # Timing the profile you would go back to anyway is just a plain switch.
    await call(hass, "select_profile", profile="A", hours=1)
    await call(hass, "select_profile", profile="B", hours=1)
    assert attrs(hass)["revert_at"] is None


async def test_rename_and_remove(hass: HomeAssistant, calls: Calls, aioclient_mock) -> None:
    await start(hass, aioclient_mock)
    default_id = attrs(hass)["active_profile"]
    await call(hass, "add_profile", name="Fast", plan=FAST)
    await call(hass, "rename_profile", profile="Fast", name="Road trip")
    assert names(hass) == ["Default", "Road trip"]
    assert hass.states.get(SELECT).attributes["options"] == [
        "Default",
        "Road trip",
        "Disabled",
    ]

    # Removing the active timed profile falls back to where it would return.
    await call(hass, "select_profile", profile="Road trip", hours=1)
    await call(hass, "remove_profile", profile="Road trip")
    a = attrs(hass)
    assert names(hass) == ["Default"]
    assert a["active_profile"] == default_id and a["revert_at"] is None
    assert hass.states.get(MODE).state == "off"


@pytest.mark.parametrize(
    ("service", "data"),
    [
        ("add_profile", {"name": "default"}),  # duplicate, case-insensitive
        ("add_profile", {"name": "   "}),
        ("add_profile", {"name": "x" * 41}),
        ("add_profile", {"name": "disabled"}),  # reserved
        ("rename_profile", {"profile": "Default", "name": "Disabled"}),
        ("set_plan", {"profile": "Disabled", "plan": FAST}),
        ("remove_profile", {"profile": "Disabled"}),
        ("add_profile", {"name": "Bad", "plan": [{"to": 50, "mode": "fast"}]}),
        ("rename_profile", {"profile": "Nope", "name": "X"}),
        ("select_profile", {"profile": "Nope"}),
        ("remove_profile", {"profile": "Default"}),  # the last one
        ("set_plan", {"profile": "Nope", "plan": FAST}),
    ],
)
async def test_invalid_profile_requests_are_refused(
    hass: HomeAssistant, calls: Calls, aioclient_mock, service, data
) -> None:
    await start(hass, aioclient_mock)
    with pytest.raises(HomeAssistantError):
        await call(hass, service, **data)
    assert names(hass) == ["Default"]


async def test_at_most_eight_profiles(hass: HomeAssistant, calls: Calls, aioclient_mock) -> None:
    await start(hass, aioclient_mock)
    for index in range(7):
        await call(hass, "add_profile", name=f"P{index}")
    with pytest.raises(HomeAssistantError):
        await call(hass, "add_profile", name="One too many")
    assert len(names(hass)) == 8


async def test_plan_saved_before_profiles_existed_becomes_the_default_profile(
    hass: HomeAssistant, calls: Calls, aioclient_mock, hass_storage
) -> None:
    from pytest_homeassistant_custom_component.common import MockConfigEntry

    mock_charger(aioclient_mock, 2)
    charger_states(hass, 50)
    entry = MockConfigEntry(domain=DOMAIN, title="Car", data=CONFIG)
    entry.add_to_hass(hass)
    old_plan = [{"to": 45, "mode": "fast"}, {"to": 46, "mode": "off"}, {"to": 100, "mode": "fast"}]
    hass_storage[f"{DOMAIN}.{entry.entry_id}"] = {
        "version": 1,
        "minor_version": 1,
        "key": f"{DOMAIN}.{entry.entry_id}",
        "data": {"enabled": True, "plan": old_plan},
    }
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert names(hass) == ["Default"]
    # Including a range narrower than the card now allows.
    assert attrs(hass)["plan"] == old_plan


async def test_range_sets_the_charger_charge_mode(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    options = {"options": ["mixed", "monophasic", "threephasic"]}
    hass.states.async_set(CHARGE_MODE, "monophasic", options)
    await start(hass, aioclient_mock, soc=20, config={**CONFIG, "charge_mode_select": CHARGE_MODE})
    assert attrs(hass)["charge_mode_options"] == ["mixed", "monophasic", "threephasic"]
    # Ranges that do not set one leave the charger's choice alone.
    assert calls.for_entity(CHARGE_MODE) == []

    plan = [
        {"to": 50, "mode": "fast", "charge_mode": "threephasic"},
        {"to": 80, "mode": "pv_min", "min_current": 6, "charge_mode": "monophasic"},
        {"to": 90, "mode": "pv_only", "charge_mode": "warp"},
        {"to": 100, "mode": "off", "charge_mode": "threephasic"},
    ]
    await call(hass, "set_plan", plan=plan)
    assert attrs(hass)["plan"] == plan
    assert hass.states.get(CHARGE_MODE).state == "threephasic"

    hass.states.async_set("sensor.volvo_xc40_battery", "60")
    await hass.async_block_till_done()
    assert hass.states.get(CHARGE_MODE).state == "monophasic"

    # An option the charger does not have is reported, not sent.
    hass.states.async_set("sensor.volvo_xc40_battery", "85")
    await hass.async_block_till_done()
    assert hass.states.get(CHARGE_MODE).state == "monophasic"
    assert "warp" in attrs(hass)["last_error"]

    # "No charging" only pauses; it does not touch the charge mode.
    calls.clear()
    hass.states.async_set("sensor.volvo_xc40_battery", "95")
    await hass.async_block_till_done()
    assert calls.for_entity(CHARGE_MODE) == []
    assert hass.states.get(PAUSE).state == "on"
