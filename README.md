# EV Charging Dynamic Power

A Home Assistant integration that charges your electric car differently depending on how full the battery is. You draw ranges on a 0–100 % battery bar and pick a charging mode for each one:

<img src="docs/examples/ev-charging-plan-card.png" alt="The EV Charging Plan card: a battery bar split into ranges, each with its charging mode, the profiles above it and the charger's live power in the header" width="520">

| Battery | Mode |
|---|---|
| 0–30 % | Fast charge |
| 30–60 % | PV + min power, at least 8 A |
| 60–80 % | PV + min power, at least 6 A |
| 80–90 % | PV exclusive |
| 90–100 % | No charging |

That table is the plan you get after installing; change it from the dashboard card.

> **Status: early release.** The logic is covered by automated tests against simulated entities, but it has not yet been run against real chargers. Watch the first charging sessions, and see [Before you rely on it](#before-you-rely-on-it).

## Charging modes

| Mode | What happens |
|---|---|
| **Fast charge** | Full current, from the grid if needed. |
| **Grid + PV** | A fixed current you choose. |
| **PV + min power** | Follows the solar surplus, but never drops below the minimum current you set. |
| **PV exclusive** | Charges only from solar surplus; stops when there is none. |
| **Charger schedule** | The charger follows the schedule set up in its own app; the integration only hands control back to it. Offered for chargers that have one (V2C). |
| **No charging** | The charger is paused / stopped. |

The two PV modes can be given an amount **allowed from the grid**, in watts (−1000 to 1000). The current only goes up in whole amps (230 W on one phase), so without it up to one amp of solar is exported while the surplus grows. A positive amount lets the charger take that much from the grid to use it; a negative one always leaves that much as export. It applies all the time, not only when rounding: with 150 W the car may hold a steady 150 W of import.

Every mode except the last two can also be limited to **hours of the day**: a start and a stop, each a clock time, sunrise or sunset. Outside those hours the car does not charge in that range. A window may run past midnight (22:00 to 06:00).

## What is supported

| | Supported | Notes |
|---|---|---|
| Cars | Any car with a battery level sensor | Tested layouts: Volvo (core `volvo` integration) and MG (`mg_saic`). For MG the integration also presses the car's "start charging" switch when the car sits idle on the cable. |
| Chargers | V2C Trydan, Shelly TOP AC, any charger with a current-limit `number` | See below for how each is driven. |
| Smart meter | Any net grid power sensor (Shelly EM / 3EM / Pro detected automatically) | Only needed for chargers that cannot follow the sun on their own. |

### V2C Trydan

The charger does its own solar regulation; the integration only tells it what to do. It uses the entities of the core `v2c` integration (dynamic intensity modulation, pause session, intensity, min intensity).

Switching between "PV + min power" and "PV exclusive" is not available as an entity ([home-assistant/core#176026](https://github.com/home-assistant/core/pull/176026) would add it), so the integration writes it to the charger's local API (`http://<charger-ip>/write/DynamicPowerMode=…`). You are not asked for the charger's address: it is read from the charger's "IP address" sensor, or from the `v2c` integration. This only happens while the active range is one of the two PV modes.

The charger needs its own meter configured in the V2C app for its PV modes to work.

The amount allowed from the grid works differently in the two PV modes:

- **PV exclusive**: it is the charger's own "power deviation", and the charger keeps regulating. The charger stores it in the same setting (`ContractedPower`) as your contracted power, so it is only offered once you enter **Contracted power** under **Configure**. While a PV exclusive range is active the integration writes the amount there (0 when the range has none); in every other mode it writes your contracted power back. Without that setting nothing is written.
- **PV + min power**: the charger has no such setting. A range with an amount is regulated by the integration instead, as for the chargers below: it turns the charger's dynamic modulation off and sets the intensity from the grid power sensor (the charger's "house power" by default). A range without an amount is left to the charger, as before.

### Shelly TOP AC and other chargers

These only accept a current limit, so the integration does the regulation: every 10 seconds it reads the grid power, works out how much current the car can take without importing, and adjusts the limit. The surplus is averaged over 30 seconds. In PV exclusive, charging starts after one minute of sufficient surplus and stops after two minutes without it.

The grid sensor must be the **net** power at the grid connection: positive when importing, negative when exporting. If yours is the other way round, turn on "Invert the smart meter sign".

## Installation

Requires Home Assistant 2026.11 or newer.

1. Open **Settings → Marketplace**.
2. Under **Add from link**, enter `https://github.com/nmatei/ha-ev-charging-dynamic-power` (or `nmatei/ha-ev-charging-dynamic-power`). Connect your GitHub account if the dialog asks for it.
3. Install **EV Charging Dynamic Power** and restart Home Assistant.
4. Go to **Settings → Devices & services → Add integration** and search for *EV Charging Dynamic Power*.

To install manually instead, copy the `custom_components/ev_charging_dynamic_power` folder into the `custom_components` folder of your Home Assistant configuration and restart.

## Setup

1. Give the pair a name (for example "Volvo on V2C"), pick the car's **battery level** sensor and **any one entity** of the charger.
2. The next screen lists the other entities found on those devices. Correct anything that is wrong and submit.

To change entities later, open the integration and choose **Configure**.

Add the integration once per car + charger pair. When two pairs use the same charger, only one can be active: turning on "Follow charging plan" for one turns it off for the other.

## Dashboard card

Edit a dashboard → **Add card** → **EV Charging Plan**, and select the pair's *Charging mode* sensor. No separate card installation is needed.

- Drag the limits between ranges (arrow keys also work; hold Shift for 1 % steps). A range cannot be made narrower than 5 %.
- Tap a range to change its mode and current, split it, or delete it.
- A **Fast charge** range shows what it can reach, for example "max 7.4kW": its own current, or the charger maximum, on the phases of its charge mode. When the number of phases is not known it shows the current instead ("max 32A").
- The **i** under the bar explains the bar and the buttons next to it.
- The badge next to the title shows what the charger is drawing right now. While it charges, the badge is green when the house is not importing from the grid and yellow when it is (at least partly charging from the grid).
- A **PV + min power** or **PV exclusive** range has **Allowed from grid (W)**; see [Charging modes](#charging-modes). The field is hidden where the charger cannot honour it.
- If the charger has a charge mode selector (single / three phase on a V2C), each range can set it; "Leave as is" keeps whatever the charger is on.
- **Active hours** limits a range to part of the day: "All day", or "Only between" a start and a stop, each "At a time", "Sunrise" or "Sunset". "Sunrise – Sunset" in the same list sets both ends in one tap. A range with hours shows a small clock; while it is the active range but outside its hours, the card says when it starts ("Scheduled at 07:30").
- **Save** applies the plan immediately.

Tapping a range opens its settings under the bar:

<img src="docs/examples/ev-charging-plan-card-edit-mode.png" alt="A range selected in the card: mode buttons, charge mode, minimum current, active hours, Split and Delete range" width="420">

### Profiles

A profile is a complete plan with a name, for example an everyday "Safe & Eco" and a "Fast to 100" for the night before a trip. The tabs at the top of the card show them:

- Tap a tab to view and edit that profile. Editing a profile does not activate it.
- Under the bar, on the left: the pencil renames and the bin deletes the profile you are viewing; **+** adds one (a copy of the active plan to start from).
- **Activate** asks for how long: until you change it, or 1, 2, 4, 8, 12 or 24 hours. After a timed activation the previous profile comes back by itself. The end time is saved, so it survives a Home Assistant restart; if the time ran out while Home Assistant was off, the previous profile is restored at startup.
- While a timed profile is running, the card shows when it ends and offers **Keep it active** to cancel the return.

### Disabled

The last tab, **Disabled**, is not a plan: selecting it makes the integration let go of the charger, so you can set the charger up by hand or in its own app. Like a profile, it can be chosen for a number of hours, after which the previous profile resumes, and a profile can be activated for a while from Disabled.

When the integration takes control it records the charger's settings (on a V2C: dynamic modulation, pause, intensity, minimum intensity, charge mode and the dynamic power mode), and Disabled puts them back. An instance that was already running before this existed has nothing recorded; for a V2C it then goes back to the schedule from the V2C app and leaves the rest as it is.

The "Follow charging plan" switch does the same thing: off is Disabled, on resumes the last profile.

```yaml
type: custom:ev-charging-plan-card
entity: sensor.volvo_on_v2c_charging_mode
title: Volvo        # optional
step: 5             # optional, drag step in %
```

## Entities

Per car + charger pair:

| Entity | Purpose |
|---|---|
| `sensor.<name>_charging_mode` | The mode being applied, or `unplugged` / `disabled` / `waiting`. Attributes hold the plan, the active range, and the last error. |
| `sensor.<name>_target_current` | Current requested from the charger (unknown while a V2C regulates on its own). |
| `select.<name>_charging_profile` | The active profile, or `Disabled`. Choosing one here activates it with no time limit. |
| `switch.<name>_follow_charging_plan` | Turn off to make the integration leave the charger alone. |

Actions, all targeting the *Charging mode* sensor:

| Action | Data |
|---|---|
| `ev_charging_dynamic_power.set_plan` | `plan`, optional `profile` (defaults to the active one) |
| `ev_charging_dynamic_power.select_profile` | `profile`, optional `hours` |
| `ev_charging_dynamic_power.add_profile` | `name`, optional `plan` |
| `ev_charging_dynamic_power.rename_profile` | `profile`, `name` |
| `ev_charging_dynamic_power.remove_profile` | `profile` |

`profile` is the profile's name, or `Disabled`. For example, to charge fast for the next four hours and then return to the usual plan:

```yaml
action: ev_charging_dynamic_power.select_profile
target:
  entity_id: sensor.volvo_on_v2c_charging_mode
data:
  profile: Fast to 100
  hours: 4
```

The plan can also be set from an automation:

```yaml
action: ev_charging_dynamic_power.set_plan
target:
  entity_id: sensor.volvo_on_v2c_charging_mode
data:
  plan:
    - { to: 30, mode: fast }
    - { to: 80, mode: pv_min, min_current: 8 }
    - { to: 100, mode: "off" }
```

Each range ends at `to` and starts where the previous one ends; the last must end at 100. Modes: `fast`, `grid_pv`, `pv_min`, `pv_only`, `off`. Optional `current` (fast, grid_pv) and `min_current` (pv_min) are in amps, 6–32. Optional `charge_mode` is one of the options of the charger's charge mode selector. Optional `grid_allowance` (pv_min, pv_only) is in watts, −1000 to 1000. Optional `start` and `end` (both or neither) limit the range to hours of the day: `"07:30"`, `sunrise` or `sunset`.

## Behaviour worth knowing

- Nothing is changed on the charger while no car is plugged in, while the pair is switched off, or while the battery level is unknown.
- A battery level sitting exactly on a limit does not flip modes back and forth: it has to drop 1 % under the limit to fall back to the lower range.
- Manual changes made on the charger are overwritten within about 10 seconds while a car is plugged in. Turn off "Follow charging plan" to take manual control.
- On a V2C, the PV modes replace the schedule configured in the V2C app for as long as such a range is active. Use **Charger schedule** on the ranges where you want that schedule to apply, or **Disabled** to go back to it altogether.
- Sunrise and sunset are those of your Home Assistant location, for the current day.

## Before you rely on it

1. **V2C: check the PV modes behave as named.** V2C's own documentation disagrees on which number means "PV + min power" and which "PV exclusive". On a Trydan with firmware 2.5.2 the values used here were seen to work for PV + minimum (it charges at the minimum current with no sun). If on your charger a "PV + min power" range does not charge without sun, or a "PV exclusive" range does, open **Configure** and turn on "Swap the PV mode values". The value in use is the `DynamicPowerMode` field at `http://<charger-ip>/RealTimeData`.
2. **Smart meter sign.** With solar producing and the car not charging, the grid sensor should be negative. If not, turn on "Invert the smart meter sign".
3. **V2C: contracted power.** If you entered it, check after a PV exclusive range has ended that `ContractedPower` at `http://<charger-ip>/RealTimeData` is your contracted power again, and that during the range it was the amount you allowed. This has not been confirmed on a real charger yet.
4. Watch one full session across a range limit and confirm the charger does what the *Charging mode* sensor says.

## Development

```bash
python -m venv .venv && .venv/bin/pip install -r requirements_test.txt
.venv/bin/pytest                      # integration tests

cd card
npm install
npm test && npm run typecheck         # card logic tests
npm run build                         # writes custom_components/.../frontend/
```

`card/test/test-page.html` shows the card with simulated data; serve the repository root with any static web server and open it.

The built card is committed, because the Marketplace installs the repository as it is. Pushing a tag `vX.Y.Z` that matches `version` in `manifest.json` publishes a release.
