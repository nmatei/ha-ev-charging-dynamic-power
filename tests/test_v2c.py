"""V2C: the charger regulates, we select what it does."""

from __future__ import annotations

from homeassistant.core import HomeAssistant

from custom_components.ev_charging_dynamic_power.const import DOMAIN

from .conftest import Calls, setup_entry

SOC = "sensor.volvo_xc40_battery"
PLUG = "binary_sensor.evse_connected"
DYNAMIC = "switch.evse_dynamic_intensity_modulation"
PAUSE = "switch.evse_pause_session"
INTENSITY = "number.evse_intensity"
MIN_INTENSITY = "number.evse_min_intensity"
HOST = "192.168.68.121"

CONFIG = {
    "soc_entity": SOC,
    "charger_entity": DYNAMIC,
    "charger_type": "v2c",
    "plug_entity": PLUG,
    "dynamic_switch": DYNAMIC,
    "pause_switch": PAUSE,
    "intensity_number": INTENSITY,
    "min_intensity_number": MIN_INTENSITY,
    "v2c_host": HOST,
}
LIMITS = {"min": 6, "max": 32}


def charger_states(hass: HomeAssistant, soc, *, plugged=True) -> None:
    hass.states.async_set(SOC, str(soc))
    hass.states.async_set(PLUG, "on" if plugged else "off")
    hass.states.async_set(DYNAMIC, "on")
    hass.states.async_set(PAUSE, "off")
    hass.states.async_set(INTENSITY, "16", LIMITS)
    hass.states.async_set(MIN_INTENSITY, "6", LIMITS)


def mock_charger(aioclient_mock, mode: int, contracted: int | None = None) -> None:
    data = {"DynamicPowerMode": mode}
    if contracted is not None:
        data["ContractedPower"] = contracted
    aioclient_mock.get(f"http://{HOST}/RealTimeData", json=data)
    for value in range(6):
        aioclient_mock.get(
            f"http://{HOST}/write/DynamicPowerMode={value}", text="OK"
        )
    for value in (-200, 0, 150, 7000):
        aioclient_mock.get(f"http://{HOST}/write/ContractedPower={value}", text="OK")


def writes(aioclient_mock) -> list[str]:
    return [
        str(url).rsplit("/", 1)[-1]
        for _, url, *_ in aioclient_mock.mock_calls
        if "/write/" in str(url)
    ]


async def set_plan(hass: HomeAssistant, plan: list[dict]) -> None:
    await hass.services.async_call(
        DOMAIN,
        "set_plan",
        {"entity_id": "sensor.car_charging_mode", "plan": plan},
        blocking=True,
    )
    await hass.async_block_till_done()


async def soc_to(hass: HomeAssistant, value) -> None:
    hass.states.async_set(SOC, str(value))
    await hass.async_block_till_done()


async def test_walks_through_the_default_plan(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 0)
    charger_states(hass, 20)
    await setup_entry(hass, CONFIG)
    mode = "sensor.car_charging_mode"

    # 0-30 %: fast -> modulation off, full intensity, not paused.
    assert hass.states.get(mode).state == "fast"
    assert hass.states.get(DYNAMIC).state == "off"
    assert hass.states.get(INTENSITY).state == "32.0"
    assert hass.states.get(PAUSE).state == "off"
    assert writes(aioclient_mock) == []
    assert hass.states.get("sensor.car_target_current").state == "32.0"

    # 30-60 %: PV + min 8 A, charger told to use its PV + minimum mode.
    await soc_to(hass, 30)
    assert hass.states.get(mode).state == "pv_min"
    assert hass.states.get(DYNAMIC).state == "on"
    assert hass.states.get(MIN_INTENSITY).state == "8.0"
    assert writes(aioclient_mock) == ["DynamicPowerMode=2"]
    assert hass.states.get("sensor.car_target_current").state == "unknown"

    # 60-80 %: PV + min 6 A; mode already confirmed, no new HTTP write.
    await soc_to(hass, 60)
    assert hass.states.get(MIN_INTENSITY).state == "6.0"
    assert writes(aioclient_mock) == ["DynamicPowerMode=2"]

    # 80-90 %: PV exclusive (charger still reports the old mode -> write).
    await soc_to(hass, 80)
    assert hass.states.get(mode).state == "pv_only"
    assert writes(aioclient_mock)[-1] == "DynamicPowerMode=3"
    assert hass.states.get(DYNAMIC).state == "on"
    assert hass.states.get(PAUSE).state == "off"

    # 90-100 %: paused.
    await soc_to(hass, 90)
    assert hass.states.get(mode).state == "off"
    assert hass.states.get(PAUSE).state == "on"

    # Battery drained back down: resumes.
    await soc_to(hass, 85)
    assert hass.states.get(mode).state == "pv_only"
    assert hass.states.get(PAUSE).state == "off"


async def test_no_write_when_charger_already_in_the_right_mode(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 2)
    charger_states(hass, 45)
    await setup_entry(hass, CONFIG)
    assert writes(aioclient_mock) == []
    # Already-correct entities are not written again either.
    assert calls.for_entity(DYNAMIC) == []
    assert calls.for_entity(PAUSE) == []
    assert calls.for_entity(MIN_INTENSITY) == [("set_value", 8.0)]


async def test_swap_option_reverses_the_pv_mode_values(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 0)
    charger_states(hass, 45)
    await setup_entry(hass, {**CONFIG, "v2c_swap_pv_modes": True})
    assert writes(aioclient_mock) == ["DynamicPowerMode=3"]


async def test_unreachable_charger_still_gets_entity_commands(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    aioclient_mock.get(f"http://{HOST}/RealTimeData", exc=TimeoutError())
    charger_states(hass, 45)
    hass.states.async_set(DYNAMIC, "off")
    await setup_entry(hass, CONFIG)
    assert hass.states.get(DYNAMIC).state == "on"
    assert hass.states.get(MIN_INTENSITY).state == "8.0"
    error = hass.states.get("sensor.car_charging_mode").attributes["last_error"]
    assert "dynamic power mode not set" in error


async def test_nothing_is_touched_while_unplugged_or_disabled(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 0)
    charger_states(hass, 20, plugged=False)
    await setup_entry(hass, CONFIG)
    assert hass.states.get("sensor.car_charging_mode").state == "unplugged"
    assert calls.log == []

    # Disabled, then plugged in: still nothing.
    await hass.services.async_call(
        "switch", "turn_off", {"entity_id": "switch.car_follow_charging_plan"}, blocking=True
    )
    hass.states.async_set(PLUG, "on")
    await hass.async_block_till_done()
    assert hass.states.get("sensor.car_charging_mode").state == "disabled"
    assert calls.log == []


async def test_unknown_battery_level_keeps_the_current_mode(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 0)
    charger_states(hass, 20)
    await setup_entry(hass, CONFIG)
    calls.clear()
    await soc_to(hass, "unavailable")
    assert hass.states.get("sensor.car_charging_mode").state == "fast"
    assert calls.log == []


async def test_plan_keeps_applying_with_the_last_known_battery_level(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 0)
    charger_states(hass, 20)
    await setup_entry(hass, CONFIG)
    mode = "sensor.car_charging_mode"
    assert hass.states.get(mode).attributes["battery_stale"] is False

    await soc_to(hass, "unavailable")
    # A new plan is still applied, for the 20 % read before the sensor went.
    await set_plan(
        hass,
        [{"to": 50, "mode": "grid_pv", "current": 10}, {"to": 100, "mode": "off"}],
    )
    state = hass.states.get(mode)
    assert state.state == "grid_pv"
    assert state.attributes["battery_level"] == 20
    assert state.attributes["battery_stale"] is True
    assert hass.states.get(INTENSITY).state == "10.0"
    assert hass.states.get(DYNAMIC).state == "off"

    await soc_to(hass, 60)
    state = hass.states.get(mode)
    assert state.state == "off"
    assert state.attributes["battery_stale"] is False
    assert hass.states.get(PAUSE).state == "on"


async def test_last_known_battery_level_survives_a_restart(
    hass: HomeAssistant, calls: Calls, aioclient_mock, hass_storage
) -> None:
    mock_charger(aioclient_mock, 0)
    charger_states(hass, 20)
    entry = await setup_entry(hass, CONFIG)
    assert hass_storage[f"{DOMAIN}.{entry.entry_id}"]["data"]["soc"] == 20

    hass.states.async_set(SOC, "unavailable")
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    state = hass.states.get("sensor.car_charging_mode")
    assert state.state == "fast"
    assert state.attributes["battery_level"] == 20
    assert state.attributes["battery_stale"] is True


async def test_battery_level_never_read_still_waits(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 0)
    charger_states(hass, "unavailable")
    await setup_entry(hass, CONFIG)
    state = hass.states.get("sensor.car_charging_mode")
    assert state.state == "waiting"
    assert state.attributes["battery_stale"] is False
    assert calls.log == []


async def test_set_plan_service_applies_and_persists(
    hass: HomeAssistant, calls: Calls, aioclient_mock, hass_storage
) -> None:
    mock_charger(aioclient_mock, 0)
    charger_states(hass, 20)
    entry = await setup_entry(hass, CONFIG)
    plan = [{"to": 50, "mode": "off"}, {"to": 100, "mode": "grid_pv", "current": 10}]
    await hass.services.async_call(
        DOMAIN,
        "set_plan",
        {"entity_id": "sensor.car_charging_mode", "plan": plan},
        blocking=True,
    )
    await hass.async_block_till_done()
    state = hass.states.get("sensor.car_charging_mode")
    assert state.state == "off"
    assert state.attributes["plan"] == plan
    assert hass.states.get(PAUSE).state == "on"

    await soc_to(hass, 70)
    assert hass.states.get(INTENSITY).state == "10.0"
    assert hass.states.get(DYNAMIC).state == "off"

    # Survives a reload.
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert hass.states.get("sensor.car_charging_mode").attributes["plan"] == plan


async def test_invalid_plan_is_refused_and_old_plan_kept(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    import pytest
    from homeassistant.exceptions import HomeAssistantError

    mock_charger(aioclient_mock, 0)
    charger_states(hass, 20)
    await setup_entry(hass, CONFIG)
    with pytest.raises(HomeAssistantError):
        await hass.services.async_call(
            DOMAIN,
            "set_plan",
            {"entity_id": "sensor.car_charging_mode", "plan": [{"to": 50, "mode": "fast"}]},
            blocking=True,
        )
    assert len(hass.states.get("sensor.car_charging_mode").attributes["plan"]) == 5


async def test_enabling_one_instance_disables_others_on_the_same_charger(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 0)
    charger_states(hass, 20)
    hass.states.async_set("sensor.mg_soc", "50")
    await setup_entry(hass, CONFIG, title="Volvo")
    await setup_entry(hass, {**CONFIG, "soc_entity": "sensor.mg_soc"}, title="MG")
    # The second instance on a charger starts off instead of fighting.
    assert hass.states.get("switch.volvo_follow_charging_plan").state == "on"
    assert hass.states.get("switch.mg_follow_charging_plan").state == "off"

    await hass.services.async_call(
        "switch", "turn_on", {"entity_id": "switch.mg_follow_charging_plan"}, blocking=True
    )
    await hass.async_block_till_done()
    assert hass.states.get("switch.mg_follow_charging_plan").state == "on"
    assert hass.states.get("switch.volvo_follow_charging_plan").state == "off"
    assert hass.states.get("sensor.volvo_charging_mode").state == "disabled"
    assert hass.states.get("sensor.mg_charging_mode").state == "pv_min"


async def test_power_source_tells_solar_from_grid_charging(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 2)
    charger_states(hass, 45)
    power, grid = "sensor.evse_charge_power", "sensor.evse_house_power"
    await setup_entry(
        hass, {**CONFIG, "charger_power_entity": power, "grid_power_entity": grid}
    )
    controller = next(iter(hass.data[DOMAIN].values()))

    async def source(charger, unit, net) -> str | None:
        hass.states.async_set(power, str(charger), {"unit_of_measurement": unit})
        hass.states.async_set(grid, str(net), {"unit_of_measurement": "W"})
        await controller.async_evaluate()
        return hass.states.get("sensor.car_charging_mode").attributes["power_source"]

    # Not charging: nothing to say, whatever the house does.
    assert await source(0, "kW", 1700) is None
    assert await source(0.02, "kW", 1700) is None
    # Charging while the house imports: from the grid.
    assert await source(1.2, "kW", 1734) == "grid"
    # Charging while exporting, or importing only meter noise: solar.
    assert await source(1.2, "kW", -800) == "solar"
    assert await source(1200, "W", 60) == "solar"
    assert await source(1200, "W", 101) == "grid"
    # A reading missing: do not guess.
    assert await source(1.2, "kW", "unavailable") is None
    assert await source("unknown", "kW", 500) is None

    # A meter that reports export as positive.
    controller.config["invert_grid"] = True
    assert await source(1.2, "kW", 900) == "solar"
    assert await source(1.2, "kW", -900) == "grid"


async def test_sensor_reports_what_a_fast_charge_can_reach(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 2)
    charger_states(hass, 45)
    select = "select.evse_charge_mode"
    hass.states.async_set(select, "monophasic")
    await setup_entry(hass, {**CONFIG, "charge_mode_select": select})
    controller = next(iter(hass.data[DOMAIN].values()))

    async def reach() -> tuple:
        await controller.async_evaluate()
        attrs = hass.states.get("sensor.car_charging_mode").attributes
        return attrs["max_current"], attrs["phases"]

    assert await reach() == (32, 1)
    hass.states.async_set(select, "threephasic")
    assert await reach() == (32, 3)
    # "mixed" leaves the choice to the charger: the phases are not known.
    hass.states.async_set(select, "mixed")
    assert await reach() == (32, None)
    # The owner's own maximum caps the charger's.
    controller.config["max_current"] = 16
    assert await reach() == (16, None)
    # No charge-mode select at all.
    controller.config["charge_mode_select"] = None
    assert await reach() == (16, None)


ALLOWANCE_PLAN = [
    {"to": 50, "mode": "pv_only", "grid_allowance": 150},
    {"to": 80, "mode": "pv_min", "min_current": 6},
    {"to": 100, "mode": "fast"},
]


async def test_pv_exclusive_allowance_is_the_chargers_own_deviation(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 2, contracted=7000)
    charger_states(hass, 60)
    await setup_entry(hass, {**CONFIG, "v2c_contracted_power": 7000})
    await set_plan(hass, ALLOWANCE_PLAN)
    assert writes(aioclient_mock) == []
    attrs = hass.states.get("sensor.car_charging_mode").attributes
    assert attrs["grid_allowance_modes"] == ["pv_only"]

    # Entering PV exclusive: the deviation goes in before the mode, so the
    # charger never reads the contracted power as a deviation.
    await soc_to(hass, 20)
    assert writes(aioclient_mock) == ["ContractedPower=150", "DynamicPowerMode=3"]
    # The charger still regulates by itself.
    assert hass.states.get(DYNAMIC).state == "on"
    assert calls.for_entity(INTENSITY) == []

    # Leaving it: the mode first, then the contracted power is put back.
    aioclient_mock.clear_requests()
    mock_charger(aioclient_mock, 3, contracted=150)
    await soc_to(hass, 60)
    assert writes(aioclient_mock) == ["DynamicPowerMode=2", "ContractedPower=7000"]

    # A fixed-current range must not inherit a deviation either.
    await soc_to(hass, 20)
    aioclient_mock.clear_requests()
    mock_charger(aioclient_mock, 3, contracted=150)
    await soc_to(hass, 90)
    assert writes(aioclient_mock) == ["ContractedPower=7000"]


async def test_pv_exclusive_without_allowance_holds_a_zero_deviation(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 2, contracted=7000)
    charger_states(hass, 85)
    await setup_entry(hass, {**CONFIG, "v2c_contracted_power": 7000})
    assert writes(aioclient_mock) == ["ContractedPower=0", "DynamicPowerMode=3"]


async def test_contracted_power_is_never_written_unless_the_owner_gave_it(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 2, contracted=7000)
    charger_states(hass, 20)
    await setup_entry(hass, CONFIG)
    await set_plan(hass, ALLOWANCE_PLAN)
    await soc_to(hass, 60)
    await soc_to(hass, 90)
    assert writes(aioclient_mock) == ["DynamicPowerMode=3"]
    attrs = hass.states.get("sensor.car_charging_mode").attributes
    assert attrs["grid_allowance_modes"] == []


async def test_disabling_puts_the_contracted_power_back(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 2, contracted=7000)
    charger_states(hass, 20)
    await setup_entry(hass, {**CONFIG, "v2c_contracted_power": 7000})
    switch = "switch.car_follow_charging_plan"
    # Off and on again, so the snapshot is taken with the option in place.
    for service in ("turn_off", "turn_on"):
        await hass.services.async_call(
            "switch", service, {"entity_id": switch}, blocking=True
        )
    await set_plan(hass, ALLOWANCE_PLAN)
    aioclient_mock.clear_requests()
    mock_charger(aioclient_mock, 3, contracted=150)
    await hass.services.async_call(
        "switch", "turn_off", {"entity_id": switch}, blocking=True
    )
    assert writes(aioclient_mock) == ["DynamicPowerMode=2", "ContractedPower=7000"]


POWER, GRID = "sensor.evse_charge_power", "sensor.evse_house_power"
REGULATED = {**CONFIG, "charger_power_entity": POWER, "grid_power_entity": GRID}


async def regulated_rig(hass: HomeAssistant, aioclient_mock, plan):
    """A V2C whose power follows the intensity we give it."""
    mock_charger(aioclient_mock, 2)
    charger_states(hass, 45)
    hass.states.async_set(POWER, "0", {"unit_of_measurement": "W"})
    hass.states.async_set(GRID, "0", {"unit_of_measurement": "W"})
    await setup_entry(hass, REGULATED)
    controller = next(iter(hass.data[DOMAIN].values()))
    clock = [controller.adapter._now()]
    controller.adapter._now = lambda: clock[0]
    await set_plan(hass, plan)

    async def step(house: float) -> float:
        clock[0] += 10
        amps = float(hass.states.get(INTENSITY).state)
        hass.states.async_set(POWER, str(amps * 230), {"unit_of_measurement": "W"})
        hass.states.async_set(
            GRID, str(house + amps * 230), {"unit_of_measurement": "W"}
        )
        await controller.async_evaluate()
        return float(hass.states.get(INTENSITY).state)

    return step


async def test_pv_min_with_an_allowance_is_regulated_by_us(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    plan = [{"to": 100, "mode": "pv_min", "min_current": 8, "grid_allowance": 150}]
    step = await regulated_rig(hass, aioclient_mock, plan)
    attrs = hass.states.get("sensor.car_charging_mode").attributes
    assert attrs["grid_allowance_modes"] == ["pv_min"]
    # The charger has no deviation in this mode: its modulation is off and
    # the intensity is ours.
    assert hass.states.get(DYNAMIC).state == "off"
    assert hass.states.get(INTENSITY).state == "8.0"
    assert hass.states.get(PAUSE).state == "off"

    # 2.2 kW of surplus is 9.6 A; with 150 W allowed from the grid, 10 A.
    for _ in range(6):
        amps = await step(-2200)
    assert amps == 10
    assert hass.states.get("sensor.car_target_current").state == "10"
    # No sun: never under the range's minimum.
    for _ in range(6):
        amps = await step(1500)
    assert amps == 8

    # Without a grid reading it stays at the minimum and says why.
    hass.states.async_set(GRID, "unavailable")
    await next(iter(hass.data[DOMAIN].values())).async_evaluate()
    assert hass.states.get(INTENSITY).state == "8.0"
    attrs = hass.states.get("sensor.car_charging_mode").attributes
    assert attrs["last_error"] == "Grid power sensor unavailable"


async def test_pv_min_without_an_allowance_is_left_to_the_charger(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    plan = [{"to": 100, "mode": "pv_min", "min_current": 8}]
    step = await regulated_rig(hass, aioclient_mock, plan)
    calls.clear()
    for _ in range(6):
        await step(-3000)
    assert hass.states.get(DYNAMIC).state == "on"
    assert calls.for_entity(INTENSITY) == []
    assert hass.states.get("sensor.car_target_current").state == "unknown"


REGULATED_BY = "sensor.car_regulated_by"
SENT = "sensor.car_sent_to_charger"
SETTINGS = "sensor.car_charger_settings"


async def test_sensors_say_the_charger_regulates_pv_min_without_an_allowance(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 2)
    charger_states(hass, 45)
    await setup_entry(hass, CONFIG)
    assert hass.states.get(REGULATED_BY).state == "charger"
    sent = hass.states.get(SENT)
    assert sent.state == "pv_min"
    assert sent.attributes["dynamic_power_mode"] == 2
    assert sent.attributes["settings_confirmed"] is True
    assert sent.attributes["dynamic_modulation"] is True
    assert sent.attributes["min_intensity"] == 8
    assert sent.attributes["paused"] is False

    # Fast: a fixed current, nobody follows the surplus.
    await soc_to(hass, 20)
    assert hass.states.get(REGULATED_BY).state == "none"
    sent = hass.states.get(SENT)
    assert sent.state == "fixed_current"
    assert sent.attributes["dynamic_modulation"] is False
    assert sent.attributes["intensity"] == 32

    await soc_to(hass, 95)
    assert hass.states.get(SENT).state == "paused"

    # Unplugged: nothing is being sent.
    hass.states.async_set(PLUG, "off")
    await hass.async_block_till_done()
    assert hass.states.get(REGULATED_BY).state == "unknown"
    assert hass.states.get(SENT).state == "unknown"


async def test_sensors_say_we_regulate_pv_min_with_an_allowance(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    plan = [{"to": 100, "mode": "pv_min", "min_current": 8, "grid_allowance": 150}]
    step = await regulated_rig(hass, aioclient_mock, plan)
    for _ in range(6):
        await step(-2200)
    assert hass.states.get(REGULATED_BY).state == "integration"
    sent = hass.states.get(SENT)
    assert sent.state == "fixed_current"
    assert sent.attributes["dynamic_modulation"] is False
    assert sent.attributes["intensity"] == 10


async def test_sent_to_charger_shows_the_raw_mode_when_swapped(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 0)
    charger_states(hass, 45)
    await setup_entry(hass, {**CONFIG, "v2c_swap_pv_modes": True})
    sent = hass.states.get(SENT)
    assert sent.state == "pv_min"
    assert sent.attributes["dynamic_power_mode"] == 3
    assert hass.states.get(SETTINGS).attributes["v2c_swap_pv_modes"] is True


async def test_charger_settings_carry_what_the_charger_answered(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    aioclient_mock.get(
        f"http://{HOST}/RealTimeData",
        json={
            "DynamicPowerMode": 2,
            "PauseDynamic": 1,
            "Dynamic": 1,
            "MinIntensity": 6,
            "ChargeEnergy": 4.38,
        },
    )
    charger_states(hass, 45)
    await setup_entry(hass, CONFIG)
    settings = hass.states.get(SETTINGS)
    assert settings.state not in ("unknown", "unavailable")
    attrs = settings.attributes
    assert attrs["DynamicPowerMode"] == 2
    assert attrs["PauseDynamic"] == 1
    assert attrs["MinIntensity"] == 6
    # Measurements are not settings.
    assert "ChargeEnergy" not in attrs
    # The entities we drive the charger with, and where it was found.
    assert attrs["dynamic_switch"] == DYNAMIC
    assert attrs["pause_switch"] == PAUSE
    assert attrs["host"] == HOST
    assert attrs["max_current"] == 32


async def test_unreachable_charger_is_shown_as_not_confirmed(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    aioclient_mock.get(f"http://{HOST}/RealTimeData", exc=TimeoutError())
    charger_states(hass, 45)
    await setup_entry(hass, CONFIG)
    sent = hass.states.get(SENT)
    assert sent.attributes["dynamic_power_mode"] == 2
    assert sent.attributes["settings_confirmed"] is False
    assert hass.states.get(SETTINGS).state == "unknown"


async def test_the_chargers_own_mode_and_power_field_have_their_own_sensors(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    # The charger sits in PV exclusive and refuses to leave it.
    aioclient_mock.get(
        f"http://{HOST}/RealTimeData",
        json={"DynamicPowerMode": 3, "ContractedPower": 25000},
    )
    aioclient_mock.get(f"http://{HOST}/write/DynamicPowerMode=2", text="ERROR")
    charger_states(hass, 45)
    await setup_entry(hass, CONFIG)
    assert hass.states.get(SENT).state == "pv_min"
    assert hass.states.get("sensor.car_charger_pv_mode").state == "pv_only"
    power = hass.states.get("sensor.car_charger_contracted_power_deviation")
    assert power.state == "25000.0"
    mismatch = "binary_sensor.car_charger_settings_not_confirmed"
    assert hass.states.get(mismatch).state == "on"


async def test_settings_are_confirmed_once_the_charger_holds_them(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 2)
    charger_states(hass, 45)
    await setup_entry(hass, CONFIG)
    assert hass.states.get("sensor.car_charger_pv_mode").state == "pv_min"
    mismatch = "binary_sensor.car_charger_settings_not_confirmed"
    assert hass.states.get(mismatch).state == "off"
    # A mode we never select, e.g. set from the V2C app.
    controller = next(iter(hass.data[DOMAIN].values()))
    controller.adapter.reported = {"DynamicPowerMode": 5}
    await controller.async_evaluate()
    assert hass.states.get("sensor.car_charger_pv_mode").state == "other"


async def test_a_charger_entity_that_times_out_is_reported_and_retried(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    mock_charger(aioclient_mock, 2)
    charger_states(hass, 45)
    hass.states.async_set(DYNAMIC, "off")

    # The v2c integration lets its library's timeout through as it is.
    async def timeout(call) -> None:
        raise TimeoutError

    hass.services.async_register("switch", "turn_on", timeout)
    await setup_entry(hass, CONFIG)
    error = hass.states.get("sensor.car_charging_mode").attributes["last_error"]
    assert error == f"switch.turn_on failed on {DYNAMIC}: TimeoutError"

    # The charger answers again: the next evaluation finishes the job.
    hass.services.async_register("switch", "turn_on", calls._switch)
    hass.states.async_set(SOC, "46")
    await hass.async_block_till_done()
    assert hass.states.get(DYNAMIC).state == "on"
    assert hass.states.get("sensor.car_charging_mode").attributes["last_error"] is None
