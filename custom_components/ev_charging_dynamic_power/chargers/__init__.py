"""Charger adapters."""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant

from ..const import CHARGER_V2C, CONF_CHARGER_TYPE
from .base import ChargerAdapter
from .calculated import CalculatedAdapter
from .v2c import V2CAdapter


def create_adapter(hass: HomeAssistant, config: dict[str, Any]) -> ChargerAdapter:
    """Build the adapter matching the configured charger type."""
    if config.get(CONF_CHARGER_TYPE) == CHARGER_V2C:
        return V2CAdapter(hass, config)
    return CalculatedAdapter(hass, config)


__all__ = ["ChargerAdapter", "CalculatedAdapter", "V2CAdapter", "create_adapter"]
