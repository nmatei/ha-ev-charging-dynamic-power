"""Shelly TOP AC / generic: we regulate the current from the smart meter."""

from __future__ import annotations

import time

import pytest

from homeassistant.core import HomeAssistant

from custom_components.ev_charging_dynamic_power.const import DOMAIN
from custom_components.ev_charging_dynamic_power.controller import ChargingController

from .conftest import Calls, setup_entry

SOC = "sensor.mg_mg4_ev_urban_state_of_charge"
CAR_SWITCH = "switch.mg_mg4_ev_urban_charging"
STATE = "sensor.ev_charger_state"
LIMIT = "number.ev_charger_curent_limit"
SWITCH = "switch.ev_charger_charging"
POWER = "sensor.ev_charger_power"
GRID = "sensor.shelly_em_power"

CONFIG = {
    "soc_entity": SOC,
    "charger_entity": LIMIT,
    "charger_type": "shelly_top_ac",
    "plug_entity": STATE,
    "current_number": LIMIT,
    "charger_switch": SWITCH,
    "charger_power_entity": POWER,
    "grid_power_entity": GRID,
    "phases": 1,
}


class Rig:
    """A charger whose power follows its switch and current limit."""

    def __init__(self, hass: HomeAssistant, controller: ChargingController) -> None:
        self.hass = hass
        self.controller = controller
        # Continue from the real clock the adapter used during setup.
        self.clock = time.monotonic()
        controller.adapter._now = lambda: self.clock
        self.phases = controller.config.get("phases", 1)

    @property
    def amps(self) -> float:
        return float(self.hass.states.get(LIMIT).state)

    @property
    def charging(self) -> bool:
        return self.hass.states.get(SWITCH).state == "on"

    async def step(self, *, house: float, seconds: float = 10) -> None:
        """Advance time with ``house`` W net (PV shows as negative) besides the car."""
        self.clock += seconds
        charger = self.amps * 230 * self.phases if self.charging else 0
        self.hass.states.async_set(POWER, str(charger), {"unit_of_measurement": "W"})
        self.hass.states.async_set(
            GRID, str(house + charger), {"unit_of_measurement": "W"}
        )
        await self.controller.async_evaluate()


async def make_rig(hass: HomeAssistant, soc, config=CONFIG, *, limit_max=16) -> Rig:
    hass.states.async_set(SOC, str(soc))
    hass.states.async_set(STATE, "charger_insert")
    hass.states.async_set(LIMIT, "6", {"min": 6, "max": limit_max})
    hass.states.async_set(SWITCH, "off")
    hass.states.async_set(POWER, "0", {"unit_of_measurement": "W"})
    hass.states.async_set(GRID, "0", {"unit_of_measurement": "W"})
    entry = await setup_entry(hass, config)
    return Rig(hass, hass.data[DOMAIN][entry.entry_id])


async def test_fast_charges_at_the_charger_maximum(hass: HomeAssistant, calls: Calls):
    rig = await make_rig(hass, 20)
    assert rig.charging and rig.amps == 16
    assert hass.states.get("sensor.car_target_current").state == "16.0"


async def test_max_current_option_caps_fast_charging(hass: HomeAssistant, calls: Calls):
    rig = await make_rig(hass, 20, {**CONFIG, "max_current": 10})
    assert rig.amps == 10


async def test_off_stops_the_charger(hass: HomeAssistant, calls: Calls):
    hass.states.async_set(SWITCH, "on")
    rig = await make_rig(hass, 95)
    hass.states.async_set(SWITCH, "on")
    await rig.step(house=0)
    assert not rig.charging


async def test_pv_min_never_drops_under_the_segment_minimum(
    hass: HomeAssistant, calls: Calls
):
    rig = await make_rig(hass, 45)  # 30-60 %: PV + min 8 A
    assert rig.charging and rig.amps == 8
    # House importing 2 kW on top of the car: no surplus at all.
    for _ in range(6):
        await rig.step(house=2000)
    assert rig.charging and rig.amps == 8


async def test_pv_min_follows_the_surplus_up_and_down(
    hass: HomeAssistant, calls: Calls
):
    rig = await make_rig(hass, 45)
    # 3 kW of solar left after the house: 3000 / 230 = 13.04 -> 13 A.
    for _ in range(6):
        await rig.step(house=-3000)
    assert rig.amps == 13
    # Plenty of sun: capped at the charger maximum.
    for _ in range(6):
        await rig.step(house=-9000)
    assert rig.amps == 16
    # Clouds: back down to the minimum, never below.
    for _ in range(6):
        await rig.step(house=-500)
    assert rig.amps == 8
    # Once settled the car causes no steady export.
    assert float(hass.states.get(GRID).state) >= 0


async def test_surplus_is_averaged_and_changes_are_rate_limited(
    hass: HomeAssistant, calls: Calls
):
    rig = await make_rig(hass, 45)
    calls.clear()
    await rig.step(house=-3000, seconds=1)
    await rig.step(house=-3000, seconds=1)
    await rig.step(house=-3000, seconds=1)
    # Several evaluations within the 10 s window: at most one change.
    assert len(calls.for_entity(LIMIT)) <= 1
    # A one-sample spike does not send the current to the maximum.
    for _ in range(6):
        await rig.step(house=-3000)
    assert rig.amps == 13
    await rig.step(house=-4500)  # alone that would be 19 A -> the 16 A cap
    assert rig.amps == 14


async def test_pv_only_waits_for_enough_sun_then_rides_out_dips(
    hass: HomeAssistant, calls: Calls
):
    rig = await make_rig(hass, 85)  # 80-90 %: PV exclusive
    assert not rig.charging

    # 1 kW surplus is under the 6 A minimum (1380 W): stays off.
    for _ in range(12):
        await rig.step(house=-1000)
    assert not rig.charging

    # 2.5 kW surplus: starts only after it has held for a minute.
    await rig.step(house=-2500)
    await rig.step(house=-2500)
    assert not rig.charging
    for _ in range(8):
        await rig.step(house=-2500)
    assert rig.charging and rig.amps == 10  # 2500 / 230 = 10.9

    # Short dip: keeps going at the minimum rather than stopping.
    for _ in range(6):
        await rig.step(house=-300)
    assert rig.charging and rig.amps == 6

    # Sun gone for over two minutes: stops.
    for _ in range(12):
        await rig.step(house=-300)
    assert not rig.charging
    assert hass.states.get("sensor.car_target_current").state == "0"


async def test_pv_only_stops_without_a_meter_reading(hass: HomeAssistant, calls: Calls):
    rig = await make_rig(hass, 85)
    hass.states.async_set(SWITCH, "on")
    hass.states.async_set(GRID, "unavailable")
    await rig.controller.async_evaluate()
    assert not rig.charging
    attrs = hass.states.get("sensor.car_charging_mode").attributes
    assert attrs["last_error"] == "Grid power sensor unavailable"


async def test_pv_min_falls_back_to_minimum_without_a_meter_reading(
    hass: HomeAssistant, calls: Calls
):
    rig = await make_rig(hass, 45)
    hass.states.async_set(GRID, "unavailable")
    rig.clock += 60
    await rig.controller.async_evaluate()
    assert rig.charging and rig.amps == 8


async def test_three_phase_inverted_kw_meter(hass: HomeAssistant, calls: Calls):
    config = {**CONFIG, "phases": 3, "invert_grid": True, "charger_power_entity": None}
    rig = await make_rig(hass, 45, config)
    assert rig.amps == 8
    # Inverted meter in kW: +9 means exporting 9 kW while the car draws
    # 8 A x 3 x 230 = 5.52 kW -> 14.52 kW available -> 21 A, capped at 16.
    for _ in range(6):
        rig.clock += 10
        hass.states.async_set(GRID, "9", {"unit_of_measurement": "kW"})
        await rig.controller.async_evaluate()
    assert rig.amps == 16


async def test_car_is_asked_to_start_once_when_it_sits_idle(
    hass: HomeAssistant, calls: Calls
):
    hass.states.async_set(CAR_SWITCH, "off")
    rig = await make_rig(hass, 20, {**CONFIG, "car_charging_switch": CAR_SWITCH})
    assert calls.for_entity(CAR_SWITCH) == [("turn_on", None)]
    # The car drops back to "off": not retried straight away.
    hass.states.async_set(CAR_SWITCH, "off")
    await rig.step(house=0)
    assert len(calls.for_entity(CAR_SWITCH)) == 1


async def test_car_is_not_started_when_the_plan_says_no_charging(
    hass: HomeAssistant, calls: Calls
):
    hass.states.async_set(CAR_SWITCH, "off")
    rig = await make_rig(hass, 95, {**CONFIG, "car_charging_switch": CAR_SWITCH})
    await rig.step(house=-5000)
    assert calls.for_entity(CAR_SWITCH) == []
    # Nor in PV-exclusive while there is no sun to charge with.
    hass.states.async_set(SOC, "85")
    await rig.step(house=500)
    assert calls.for_entity(CAR_SWITCH) == []


@pytest.mark.parametrize("state", ["charger_free", "charger_free_fault"])
async def test_unplugged_charger_is_left_alone(hass: HomeAssistant, calls: Calls, state):
    rig = await make_rig(hass, 20)
    calls.clear()
    hass.states.async_set(STATE, state)
    await hass.async_block_till_done()
    await rig.step(house=-5000)
    assert hass.states.get("sensor.car_charging_mode").state == "unplugged"
    assert calls.log == []


async def test_adapter_reports_what_a_fast_charge_can_reach(
    hass: HomeAssistant, calls: Calls
) -> None:
    rig = await make_rig(hass, 20, {**CONFIG, "phases": 3}, limit_max=16)
    adapter = rig.controller.adapter
    assert (adapter.max_current, adapter.phases) == (16, 3)
    rig.controller.config["max_current"] = 10
    assert adapter.max_current == 10


async def set_plan(hass: HomeAssistant, plan: list[dict]) -> None:
    await hass.services.async_call(
        DOMAIN,
        "set_plan",
        {"entity_id": "sensor.car_charging_mode", "plan": plan},
        blocking=True,
    )
    await hass.async_block_till_done()


async def test_grid_allowance_takes_the_next_amp_before_the_surplus_covers_it(
    hass: HomeAssistant, calls: Calls
):
    rig = await make_rig(hass, 45)
    # 1.5 kW of surplus is 6.5 A: 6 A, and 120 W goes to the grid.
    await set_plan(hass, [{"to": 100, "mode": "pv_min", "min_current": 6}])
    for _ in range(6):
        await rig.step(house=-1500)
    assert rig.amps == 6
    # Allowed 150 W from the grid: 7 A, importing 110 W instead.
    await set_plan(
        hass,
        [{"to": 100, "mode": "pv_min", "min_current": 6, "grid_allowance": 150}],
    )
    for _ in range(6):
        await rig.step(house=-1500)
    assert rig.amps == 7
    assert float(hass.states.get(GRID).state) == 110


async def test_negative_grid_allowance_keeps_that_much_as_export(
    hass: HomeAssistant, calls: Calls
):
    rig = await make_rig(hass, 45)
    await set_plan(
        hass,
        [{"to": 100, "mode": "pv_min", "min_current": 6, "grid_allowance": -300}],
    )
    # 3 kW of surplus would be 13 A; keeping 300 W back leaves 11 A.
    for _ in range(6):
        await rig.step(house=-3000)
    assert rig.amps == 11
    assert float(hass.states.get(GRID).state) <= -300


async def test_grid_allowance_lowers_what_pv_exclusive_needs_to_start(
    hass: HomeAssistant, calls: Calls
):
    rig = await make_rig(hass, 85)
    # 1.3 kW is under the 6 A minimum (1380 W): never starts.
    await set_plan(hass, [{"to": 100, "mode": "pv_only"}])
    for _ in range(12):
        await rig.step(house=-1300)
    assert not rig.charging
    await set_plan(hass, [{"to": 100, "mode": "pv_only", "grid_allowance": 100}])
    for _ in range(8):
        await rig.step(house=-1300)
    assert rig.charging and rig.amps == 6
    modes = hass.states.get("sensor.car_charging_mode").attributes[
        "grid_allowance_modes"
    ]
    assert modes == ["pv_min", "pv_only"]


async def test_sensors_say_we_regulate_a_charger_that_only_takes_a_current(
    hass: HomeAssistant, calls: Calls
) -> None:
    rig = await make_rig(hass, 45)
    await rig.step(house=-3000)
    assert hass.states.get("sensor.car_regulated_by").state == "integration"
    sent = hass.states.get("sensor.car_sent_to_charger")
    assert sent.state == "fixed_current"
    assert sent.attributes == {
        "current": rig.amps,
        "charging": True,
        "options": sent.attributes["options"],
        "device_class": "enum",
        "friendly_name": "Car Sent to charger",
    }
    # This kind of charger has no settings of its own to read.
    assert hass.states.get("sensor.car_charger_settings") is None

    hass.states.async_set(SOC, "95")
    await hass.async_block_till_done()
    assert hass.states.get("sensor.car_regulated_by").state == "none"
    assert hass.states.get("sensor.car_sent_to_charger").state == "paused"
