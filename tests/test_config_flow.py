"""Config flow, options flow and entity discovery."""

from __future__ import annotations

from pytest_homeassistant_custom_component.common import MockConfigEntry

from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import device_registry as dr, entity_registry as er

from custom_components.ev_charging_dynamic_power.const import DOMAIN
from custom_components.ev_charging_dynamic_power.discovery import (
    discover_car,
    discover_charger,
    discover_grid_meter,
    guess_charger_type,
    v2c_host,
)

from .conftest import Calls


def add_device(hass: HomeAssistant, domain: str, name: str, data=None):
    """A config entry + device of another integration, to hang entities on."""
    entry = MockConfigEntry(domain=domain, title=name, data=data or {})
    entry.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={(domain, name)}, name=name
    )

    def add(entity_domain, unique_id, object_id, **kwargs):
        return er.async_get(hass).async_get_or_create(
            entity_domain,
            domain,
            unique_id,
            suggested_object_id=object_id,
            config_entry=entry,
            device_id=device.id,
            **kwargs,
        ).entity_id

    return add


def add_volvo(hass):
    add = add_device(hass, "volvo", "Volvo XC40")
    add("sensor", "yv1_battery_charge_level", "volvo_xc40_battery",
        original_device_class="battery")
    add("sensor", "yv1_charger_connection_status",
        "volvo_xc40_charging_connection_status",
        translation_key="charger_connection_status")
    add("sensor", "yv1_charging_status", "volvo_xc40_charging_status",
        translation_key="charging_status")


def add_mg(hass):
    add = add_device(hass, "mg_saic", "MG MG4 EV Urban")
    add("sensor", "e1_VIN_extendedData1_soc", "mg_mg4_ev_urban_state_of_charge")
    add("switch", "e1_VIN_charging_switch", "mg_mg4_ev_urban_charging")
    add("switch", "e1_VIN_ac_switch", "mg_mg4_ev_urban_ac")
    add("binary_sensor", "e1_VIN_chargingGunState_binary_sensor",
        "mg_mg4_ev_urban_charging_gun_state", original_device_class="plug")
    add("binary_sensor", "e1_VIN_doors", "mg_mg4_ev_urban_doors",
        original_device_class="door")


def add_v2c(hass):
    add = add_device(hass, "v2c", "EVSE 192.168.68.121", {"host": "192.168.68.121"})
    p = "evse_192_168_68_121"
    add("switch", "abc_paused", f"{p}_pause_session", translation_key="paused")
    add("switch", "abc_locked", f"{p}_lock_evse", translation_key="locked")
    add("switch", "abc_pause_dynamic", f"{p}_pause_dynamic_control_modulation",
        translation_key="pause_dynamic")
    add("switch", "abc_dynamic", f"{p}_dynamic_intensity_modulation",
        translation_key="dynamic")
    add("number", "abc_max_intensity", f"{p}_max_intensity",
        translation_key="max_intensity")
    add("number", "abc_min_intensity", f"{p}_min_intensity",
        translation_key="min_intensity")
    add("number", "abc_intensity", f"{p}_intensity", translation_key="intensity")
    add("binary_sensor", "abc_ready", f"{p}_ready", translation_key="ready")
    add("binary_sensor", "abc_connected", f"{p}_connected",
        translation_key="connected", original_device_class="plug")
    add("select", "abc_charge_mode", "outside_v2c_trydan_charger_charge_mode",
        translation_key="charge_mode")
    add("sensor", "abc_house_power", f"{p}_house_power",
        translation_key="house_power", original_device_class="power")
    add("sensor", "abc_charge_power", f"{p}_charge_power",
        translation_key="charge_power", original_device_class="power")


def add_top_ac(hass):
    add = add_device(hass, "shelly", "EV Charger")
    add("number", "AABB-number:200-number_current_limit", "ev_charger_curent_limit",
        translation_key="current_limit_with_channel_name",
        original_device_class="current")
    add("switch", "AABB-boolean:200-boolean_start_charging", "ev_charger_charging",
        translation_key="charging_with_channel_name")
    add("sensor", "AABB-enum:200-enum_work_state", "ev_charger_state",
        translation_key="charger_state_with_channel_name")
    add("sensor", "AABB-object:200-object_phase_a_power", "ev_charger_phase_a_power",
        original_device_class="power")
    add("sensor", "AABB-object:200-object_total_power", "ev_charger_power",
        original_device_class="power")
    add("sensor", "AABB-number:201-number_energy_charge", "ev_charger_session_energy",
        original_device_class="energy")


def add_meter(hass):
    add = add_device(hass, "shelly", "Shelly Pro 3EM")
    add("sensor", "CCDD-em:0-a_act_power", "shelly_pro_3em_phase_a_power",
        original_device_class="power")
    add("sensor", "CCDD-em:0-total_act_power", "shelly_pro_3em_power",
        original_device_class="power")


async def test_discovers_volvo_on_v2c(hass: HomeAssistant) -> None:
    add_volvo(hass)
    add_v2c(hass)
    car = discover_car(hass, "sensor.volvo_xc40_battery")
    # Volvo has no charging control, only a connection status sensor.
    assert car == {"plug_entity": "sensor.volvo_xc40_charging_connection_status"}

    picked = "binary_sensor.evse_192_168_68_121_connected"
    assert guess_charger_type(hass, picked) == "v2c"
    p = "evse_192_168_68_121"
    assert discover_charger(hass, picked, "v2c") == {
        "dynamic_switch": f"switch.{p}_dynamic_intensity_modulation",
        "pause_switch": f"switch.{p}_pause_session",
        "min_intensity_number": f"number.{p}_min_intensity",
        "intensity_number": f"number.{p}_intensity",
        "plug_entity": f"binary_sensor.{p}_connected",
        "charge_mode_select": "select.outside_v2c_trydan_charger_charge_mode",
        "charger_power_entity": f"sensor.{p}_charge_power",
        "grid_power_entity": f"sensor.{p}_house_power",
    }


async def test_discovers_mg_on_shelly_top_ac_with_meter(hass: HomeAssistant) -> None:
    add_mg(hass)
    add_top_ac(hass)
    add_meter(hass)
    assert discover_car(hass, "sensor.mg_mg4_ev_urban_state_of_charge") == {
        "car_charging_switch": "switch.mg_mg4_ev_urban_charging",
        "plug_entity": "binary_sensor.mg_mg4_ev_urban_charging_gun_state",
    }
    picked = "number.ev_charger_curent_limit"
    assert guess_charger_type(hass, picked) == "shelly_top_ac"
    assert discover_charger(hass, picked, "shelly_top_ac") == {
        "current_number": "number.ev_charger_curent_limit",
        "charger_switch": "switch.ev_charger_charging",
        "plug_entity": "sensor.ev_charger_state",
        "charger_power_entity": "sensor.ev_charger_power",
    }
    assert discover_grid_meter(hass) == {
        "grid_power_entity": "sensor.shelly_pro_3em_power"
    }


async def test_discovery_copes_with_unregistered_entities(hass: HomeAssistant) -> None:
    assert discover_car(hass, "sensor.template_battery") == {}
    assert guess_charger_type(hass, "number.wallbox_current") == "generic"
    assert discover_charger(hass, "number.wallbox_current", "generic") == {}
    assert discover_grid_meter(hass) == {}


async def test_full_flow_prefills_detected_entities(
    hass: HomeAssistant, calls: Calls
) -> None:
    add_mg(hass)
    add_top_ac(hass)
    add_meter(hass)
    hass.states.async_set("sensor.mg_mg4_ev_urban_state_of_charge", "50")

    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert result["type"] is FlowResultType.FORM and result["step_id"] == "user"

    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {
            "name": "MG on Shelly",
            "soc_entity": "sensor.mg_mg4_ev_urban_state_of_charge",
            "charger_entity": "number.ev_charger_curent_limit",
            "charger_type": "auto",
        },
    )
    assert result["type"] is FlowResultType.FORM and result["step_id"] == "entities"
    suggested = {
        str(key): key.description["suggested_value"]
        for key in result["data_schema"].schema
        if key.description and "suggested_value" in key.description
    }
    # The charger's own state sensor is preferred over the car's cloud one.
    assert suggested == {
        "plug_entity": "sensor.ev_charger_state",
        "car_charging_switch": "switch.mg_mg4_ev_urban_charging",
        "current_number": "number.ev_charger_curent_limit",
        "charger_switch": "switch.ev_charger_charging",
        "charger_power_entity": "sensor.ev_charger_power",
        "grid_power_entity": "sensor.shelly_pro_3em_power",
    }

    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {**suggested, "phases": "3", "max_current": 16}
    )
    await hass.async_block_till_done()
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["title"] == "MG on Shelly"
    assert result["data"] == {
        "soc_entity": "sensor.mg_mg4_ev_urban_state_of_charge",
        "charger_entity": "number.ev_charger_curent_limit",
        "charger_type": "shelly_top_ac",
        **suggested,
        "invert_grid": False,
        "phases": 3,
        "max_current": 16,
        "charge_mode_select": None,
    }
    assert hass.states.get("sensor.mg_on_shelly_charging_mode") is not None


async def test_options_flow_changes_and_clears_entities(
    hass: HomeAssistant, calls: Calls
) -> None:
    data = {
        "soc_entity": "sensor.old_battery",
        "charger_entity": "number.limit",
        "charger_type": "generic",
        "plug_entity": "binary_sensor.plug",
        "car_charging_switch": "switch.car",
        "current_number": "number.limit",
        "charger_switch": "switch.charger",
        "charger_power_entity": None,
        "grid_power_entity": "sensor.grid",
        "invert_grid": False,
        "phases": 1,
        "max_current": None,
    }
    entry = MockConfigEntry(domain=DOMAIN, title="Car", data=data)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["type"] is FlowResultType.FORM and result["step_id"] == "init"
    result = await hass.config_entries.options.async_configure(
        result["flow_id"],
        {
            "soc_entity": "sensor.new_battery",
            "current_number": "number.limit",
            "charger_switch": "switch.charger",
            "grid_power_entity": "sensor.grid",
            "phases": "3",
            "invert_grid": True,
        },
    )
    await hass.async_block_till_done()
    assert result["type"] is FlowResultType.CREATE_ENTRY

    controller = hass.data[DOMAIN][entry.entry_id]
    assert controller.config["soc_entity"] == "sensor.new_battery"
    assert controller.config["phases"] == 3 and controller.config["invert_grid"] is True
    # Fields left empty are cleared, not inherited from the original data.
    assert controller.config["car_charging_switch"] is None
    assert controller.config["plug_entity"] is None
    assert controller.config["charger_type"] == "generic"


async def test_discovers_v2c_entities_by_name_when_keys_are_missing(
    hass: HomeAssistant,
) -> None:
    """The community V2C integration has no translation keys to match on."""
    add = add_device(hass, "v2c_trydan", "V2C Trydan Charger")
    p = "v2c_trydan_charger"
    add("number", "v2c_max_intensity", f"{p}_max_intensity")
    add("number", "v2c_min_intensity", f"{p}_min_intensity")
    add("number", "v2c_intensity", f"{p}_intensity")
    add("switch", "v2c_dynamic", f"{p}_dynamic")
    add("switch", "v2c_paused", f"{p}_paused")
    picked = f"number.{p}_min_intensity"
    assert guess_charger_type(hass, picked) == "v2c"
    assert discover_charger(hass, picked, "v2c") == {
        "dynamic_switch": f"switch.{p}_dynamic",
        "pause_switch": f"switch.{p}_paused",
        "min_intensity_number": f"number.{p}_min_intensity",
        "intensity_number": f"number.{p}_intensity",
    }


async def test_entries_older_than_a_setting_get_it_discovered(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    """An entry created before charge mode / charger power existed."""
    add_v2c(hass)
    p = "evse_192_168_68_121"
    aioclient_mock.get("http://192.168.68.121/RealTimeData", json={"DynamicPowerMode": 2})
    old = {
        "soc_entity": "sensor.volvo_xc40_battery",
        "charger_entity": f"switch.{p}_pause_session",
        "charger_type": "v2c",
        "plug_entity": f"binary_sensor.{p}_connected",
        "dynamic_switch": f"switch.{p}_dynamic_intensity_modulation",
        "pause_switch": f"switch.{p}_pause_session",
        "intensity_number": f"number.{p}_intensity",
        "min_intensity_number": f"number.{p}_min_intensity",
    }
    entry = MockConfigEntry(domain=DOMAIN, title="Volvo", data=old)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    config = hass.data[DOMAIN][entry.entry_id].config
    assert config["charge_mode_select"] == "select.outside_v2c_trydan_charger_charge_mode"
    assert config["charger_power_entity"] == f"sensor.{p}_charge_power"
    attrs = hass.states.get("sensor.volvo_charging_mode").attributes
    assert attrs["charger_power_entity"] == f"sensor.{p}_charge_power"

    # Once the user clears a field in the options, it stays cleared.
    result = await hass.config_entries.options.async_init(entry.entry_id)
    suggested = {
        str(key): key.description["suggested_value"]
        for key in result["data_schema"].schema
        if key.description and "suggested_value" in key.description
    }
    assert suggested["charge_mode_select"] == "select.outside_v2c_trydan_charger_charge_mode"
    suggested.pop("charge_mode_select")
    result = await hass.config_entries.options.async_configure(result["flow_id"], suggested)
    await hass.async_block_till_done()
    config = hass.data[DOMAIN][entry.entry_id].config
    assert config["charge_mode_select"] is None
    assert config["charger_power_entity"] == f"sensor.{p}_charge_power"


async def test_v2c_address_is_found_without_asking(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    add_v2c(hass)  # the v2c config entry holds 192.168.68.121
    p = "evse_192_168_68_121"
    picked = f"switch.{p}_pause_session"
    assert v2c_host(hass, picked) == "192.168.68.121"

    # The charger's own IP sensor wins: it follows an address change.
    dr.async_get(hass)
    device = er.async_get(hass).async_get(picked).device_id
    entry_id = er.async_get(hass).async_get(picked).config_entry_id
    er.async_get(hass).async_get_or_create(
        "sensor", "v2c", "abc_ip_address",
        suggested_object_id="v2c_trydan_charger_ip_address",
        config_entry=hass.config_entries.async_get_entry(entry_id),
        device_id=device, translation_key="ip_address",
    )
    hass.states.async_set("sensor.v2c_trydan_charger_ip_address", "unavailable")
    assert v2c_host(hass, picked) == "192.168.68.121"
    hass.states.async_set("sensor.v2c_trydan_charger_ip_address", "192.168.68.200")
    assert v2c_host(hass, picked) == "192.168.68.200"
    assert v2c_host(hass, "switch.not_registered") is None

    # End to end: no address anywhere in the entry, the mode is still written.
    aioclient_mock.get("http://192.168.68.200/RealTimeData", json={"DynamicPowerMode": 0})
    aioclient_mock.get("http://192.168.68.200/write/DynamicPowerMode=2", text="OK")
    hass.states.async_set("sensor.volvo_xc40_battery", "45")
    hass.states.async_set(f"binary_sensor.{p}_connected", "on")
    hass.states.async_set(f"switch.{p}_dynamic_intensity_modulation", "off")
    hass.states.async_set(f"switch.{p}_pause_session", "off")
    hass.states.async_set(f"number.{p}_intensity", "16", {"min": 6, "max": 32})
    hass.states.async_set(f"number.{p}_min_intensity", "6", {"min": 6, "max": 32})
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="Volvo",
        data={
            "soc_entity": "sensor.volvo_xc40_battery",
            "charger_entity": picked,
            "charger_type": "v2c",
            "plug_entity": f"binary_sensor.{p}_connected",
            "dynamic_switch": f"switch.{p}_dynamic_intensity_modulation",
            "pause_switch": f"switch.{p}_pause_session",
            "intensity_number": f"number.{p}_intensity",
            "min_intensity_number": f"number.{p}_min_intensity",
        },
    )
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    written = [str(url) for _, url, *_ in aioclient_mock.mock_calls if "/write/" in str(url)]
    assert written == ["http://192.168.68.200/write/DynamicPowerMode=2"]


async def test_form_refuses_the_pause_dynamic_switch_as_dynamic_switch(
    hass: HomeAssistant, calls: Calls, aioclient_mock
) -> None:
    # The entry created at the end finds the charger's address and reads it.
    aioclient_mock.get(
        "http://192.168.68.121/RealTimeData", json={"DynamicPowerMode": 2}
    )
    add_volvo(hass)
    add_v2c(hass)
    hass.states.async_set("sensor.volvo_xc40_battery", "50")
    p = "evse_192_168_68_121"

    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {
            "name": "Volvo on V2C",
            "soc_entity": "sensor.volvo_xc40_battery",
            "charger_entity": f"switch.{p}_pause_session",
            "charger_type": "auto",
        },
    )
    entities = {
        "dynamic_switch": f"switch.{p}_pause_dynamic_control_modulation",
        "pause_switch": f"switch.{p}_pause_session",
        "intensity_number": f"number.{p}_intensity",
        "min_intensity_number": f"number.{p}_min_intensity",
    }
    result = await hass.config_entries.flow.async_configure(result["flow_id"], entities)
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"dynamic_switch": "wrong_dynamic_switch"}

    # The same switch for both jobs is wrong too.
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {**entities, "dynamic_switch": entities["pause_switch"]}
    )
    assert result["errors"] == {"dynamic_switch": "wrong_dynamic_switch"}

    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {**entities, "dynamic_switch": f"switch.{p}_dynamic_intensity_modulation"},
    )
    await hass.async_block_till_done()
    assert result["type"] is FlowResultType.CREATE_ENTRY

    # The options form checks it as well, and keeps what was saved.
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    result = await hass.config_entries.options.async_init(entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"soc_entity": "sensor.volvo_xc40_battery", **entities}
    )
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"dynamic_switch": "wrong_dynamic_switch"}
    assert entry.data["dynamic_switch"] == f"switch.{p}_dynamic_intensity_modulation"
