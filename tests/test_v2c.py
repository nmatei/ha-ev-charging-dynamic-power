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


def mock_charger(aioclient_mock, mode: int) -> None:
    aioclient_mock.get(f"http://{HOST}/RealTimeData", json={"DynamicPowerMode": mode})
    for value in range(6):
        aioclient_mock.get(
            f"http://{HOST}/write/DynamicPowerMode={value}", text="OK"
        )


def writes(aioclient_mock) -> list[str]:
    return [
        str(url).rsplit("/", 1)[-1]
        for _, url, *_ in aioclient_mock.mock_calls
        if "/write/" in str(url)
    ]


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
