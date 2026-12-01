"""Config flow: pick the car battery sensor and one charger entity.

Everything else is discovered and shown in a second form for review. The
options flow shows that same form again so entities can be changed later.
"""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlowWithReload,
)
from homeassistant.const import CONF_NAME
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er, selector

from .const import (
    CHARGER_AUTO,
    CHARGER_TYPES,
    CHARGER_V2C,
    CONF_CAR_CHARGING_SWITCH,
    CONF_CHARGE_MODE_SELECT,
    CONF_CHARGER_ENTITY,
    CONF_CHARGER_POWER_ENTITY,
    CONF_CHARGER_SWITCH,
    CONF_CHARGER_TYPE,
    CONF_CONTRACTED_POWER,
    CONF_CURRENT_NUMBER,
    CONF_DYNAMIC_SWITCH,
    CONF_GRID_POWER_ENTITY,
    CONF_INTENSITY_NUMBER,
    CONF_INVERT_GRID,
    CONF_MAX_CURRENT,
    CONF_MIN_INTENSITY_NUMBER,
    CONF_PAUSE_SWITCH,
    CONF_PHASES,
    CONF_PLUG_ENTITY,
    CONF_SOC_ENTITY,
    CONF_V2C_SWAP_PV_MODES,
    DOMAIN,
    MAX_CURRENT,
    MIN_CURRENT,
)
from .discovery import (
    discover_car,
    discover_charger,
    discover_grid_meter,
    guess_charger_type,
    with_discovered_defaults,
)


def _entity(*domains: str, device_class: str | None = None) -> selector.EntitySelector:
    config: dict[str, Any] = {"domain": list(domains)}
    if device_class:
        config["device_class"] = device_class
    return selector.EntitySelector(selector.EntitySelectorConfig(**config))


def _entities_schema(charger_type: str, *, with_soc: bool) -> vol.Schema:
    """Form listing every entity used, for one charger type."""
    fields: dict[Any, Any] = {}
    if with_soc:
        fields[vol.Required(CONF_SOC_ENTITY)] = _entity("sensor")
    fields[vol.Optional(CONF_PLUG_ENTITY)] = _entity("binary_sensor", "sensor")
    fields[vol.Optional(CONF_CAR_CHARGING_SWITCH)] = _entity("switch")

    if charger_type == CHARGER_V2C:
        fields[vol.Required(CONF_DYNAMIC_SWITCH)] = _entity("switch")
        fields[vol.Required(CONF_PAUSE_SWITCH)] = _entity("switch")
        fields[vol.Required(CONF_INTENSITY_NUMBER)] = _entity("number")
        fields[vol.Required(CONF_MIN_INTENSITY_NUMBER)] = _entity("number")
        fields[vol.Optional(CONF_CHARGER_POWER_ENTITY)] = _entity(
            "sensor", device_class="power"
        )
        fields[vol.Optional(CONF_GRID_POWER_ENTITY)] = _entity(
            "sensor", device_class="power"
        )
        fields[vol.Optional(CONF_INVERT_GRID, default=False)] = (
            selector.BooleanSelector()
        )
        fields[vol.Optional(CONF_V2C_SWAP_PV_MODES, default=False)] = (
            selector.BooleanSelector()
        )
        fields[vol.Optional(CONF_CONTRACTED_POWER)] = selector.NumberSelector(
            selector.NumberSelectorConfig(
                min=1000,
                max=50000,
                step=100,
                unit_of_measurement="W",
                mode=selector.NumberSelectorMode.BOX,
            )
        )
    else:
        fields[vol.Required(CONF_CURRENT_NUMBER)] = _entity("number")
        fields[vol.Optional(CONF_CHARGER_SWITCH)] = _entity("switch")
        fields[vol.Optional(CONF_CHARGER_POWER_ENTITY)] = _entity(
            "sensor", device_class="power"
        )
        fields[vol.Required(CONF_GRID_POWER_ENTITY)] = _entity(
            "sensor", device_class="power"
        )
        fields[vol.Optional(CONF_INVERT_GRID, default=False)] = (
            selector.BooleanSelector()
        )
        fields[vol.Required(CONF_PHASES, default="1")] = selector.SelectSelector(
            selector.SelectSelectorConfig(
                options=["1", "3"], translation_key=CONF_PHASES
            )
        )

    fields[vol.Optional(CONF_CHARGE_MODE_SELECT)] = _entity("select")
    fields[vol.Optional(CONF_MAX_CURRENT)] = selector.NumberSelector(
        selector.NumberSelectorConfig(
            min=MIN_CURRENT,
            max=MAX_CURRENT,
            step=1,
            unit_of_measurement="A",
            mode=selector.NumberSelectorMode.BOX,
        )
    )
    return vol.Schema(fields)


def _clean(schema: vol.Schema, user_input: dict[str, Any]) -> dict[str, Any]:
    """Every field of the form, with None for the ones left empty.

    Explicit None matters for the options flow: it must be able to clear a
    value that was set when the entry was created.
    """
    data: dict[str, Any] = {str(key): None for key in schema.schema}
    data.update(user_input)
    if data.get(CONF_PHASES) is not None:
        data[CONF_PHASES] = int(data[CONF_PHASES])
    for key in (CONF_MAX_CURRENT, CONF_CONTRACTED_POWER):
        if data.get(key) is not None:
            data[key] = int(data[key])
    return data


def _errors(hass: HomeAssistant, data: dict[str, Any]) -> dict[str, str]:
    """Why the form cannot be saved, per field.

    A V2C has two switches with "dynamic" in their name. With the pausing one
    in place of the modulation one, PV ranges pause the modulation and fast
    ranges never turn it off.
    """
    dynamic = data.get(CONF_DYNAMIC_SWITCH)
    if not dynamic:
        return {}
    entry = er.async_get(hass).async_get(dynamic)
    key = entry.translation_key if entry else None
    if (
        dynamic == data.get(CONF_PAUSE_SWITCH)
        or key == "pause_dynamic"
        # Not registered, or no key: the name is all there is to go by.
        or (not key and "pause_dynamic" in dynamic)
    ):
        return {CONF_DYNAMIC_SWITCH: "wrong_dynamic_switch"}
    return {}


def _suggested(values: dict[str, Any]) -> dict[str, Any]:
    out = {k: v for k, v in values.items() if v is not None}
    if CONF_PHASES in out:
        out[CONF_PHASES] = str(out[CONF_PHASES])
    return out


class EvChargingConfigFlow(ConfigFlow, domain=DOMAIN):
    """Set up one car + charger pair."""

    VERSION = 1

    def __init__(self) -> None:
        self._base: dict[str, Any] = {}
        self._name = ""

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> EvChargingOptionsFlow:
        return EvChargingOptionsFlow()

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        if user_input is not None:
            charger_type = user_input[CONF_CHARGER_TYPE]
            if charger_type == CHARGER_AUTO:
                charger_type = guess_charger_type(
                    self.hass, user_input[CONF_CHARGER_ENTITY]
                )
            self._name = user_input[CONF_NAME]
            self._base = {
                CONF_SOC_ENTITY: user_input[CONF_SOC_ENTITY],
                CONF_CHARGER_ENTITY: user_input[CONF_CHARGER_ENTITY],
                CONF_CHARGER_TYPE: charger_type,
            }
            return await self.async_step_entities()

        schema = vol.Schema(
            {
                vol.Required(CONF_NAME): selector.TextSelector(),
                vol.Required(CONF_SOC_ENTITY): _entity("sensor"),
                vol.Required(CONF_CHARGER_ENTITY): _entity(
                    "switch", "number", "sensor", "binary_sensor"
                ),
                vol.Required(
                    CONF_CHARGER_TYPE, default=CHARGER_AUTO
                ): selector.SelectSelector(
                    selector.SelectSelectorConfig(
                        options=[CHARGER_AUTO, *CHARGER_TYPES],
                        translation_key=CONF_CHARGER_TYPE,
                    )
                ),
            }
        )
        return self.async_show_form(step_id="user", data_schema=schema)

    async def async_step_entities(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        charger_type = self._base[CONF_CHARGER_TYPE]
        schema = _entities_schema(charger_type, with_soc=False)

        errors: dict[str, str] = {}
        if user_input is not None:
            errors = _errors(self.hass, user_input)
            if not errors:
                return self.async_create_entry(
                    title=self._name,
                    data={**self._base, **_clean(schema, user_input)},
                )
            found = user_input
        else:
            # The charger's own plug sensor wins over the car's: it is local
            # and immediate, while car data comes from the cloud with a delay.
            found = {
                **discover_grid_meter(self.hass),
                **discover_car(self.hass, self._base[CONF_SOC_ENTITY]),
                **discover_charger(
                    self.hass, self._base[CONF_CHARGER_ENTITY], charger_type
                ),
            }
        return self.async_show_form(
            step_id="entities",
            data_schema=self.add_suggested_values_to_schema(schema, _suggested(found)),
            description_placeholders={"charger_type": charger_type},
            errors=errors,
        )


class EvChargingOptionsFlow(OptionsFlowWithReload):
    """Change the entities of an existing car + charger pair."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        current = with_discovered_defaults(
            self.hass, {**self.config_entry.data, **self.config_entry.options}
        )
        schema = _entities_schema(current[CONF_CHARGER_TYPE], with_soc=True)

        errors: dict[str, str] = {}
        if user_input is not None:
            errors = _errors(self.hass, user_input)
            if not errors:
                return self.async_create_entry(data=_clean(schema, user_input))
            current = user_input

        return self.async_show_form(
            step_id="init",
            data_schema=self.add_suggested_values_to_schema(
                schema, _suggested(current)
            ),
            errors=errors,
        )
