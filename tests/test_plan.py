"""Plan validation and segment lookup."""

import pytest

from custom_components.ev_charging_dynamic_power.plan import (
    DEFAULT_PLAN,
    PlanError,
    plan_as_dicts,
    segment_index_for_soc,
    validate_plan,
)


def test_default_plan_round_trips():
    plan = validate_plan(DEFAULT_PLAN)
    assert [s.to for s in plan] == [30, 60, 80, 90, 100]
    assert plan_as_dicts(plan) == DEFAULT_PLAN


@pytest.mark.parametrize(
    "raw",
    [
        None,
        [],
        "fast",
        [{"to": 50, "mode": "fast"}],  # does not reach 100
        [{"to": 100, "mode": "warp"}],  # unknown mode
        [{"to": 60, "mode": "fast"}, {"to": 60, "mode": "off"}, {"to": 100, "mode": "off"}],
        [{"to": 60, "mode": "fast"}, {"to": 40, "mode": "off"}, {"to": 100, "mode": "off"}],
        [{"to": 120, "mode": "fast"}],
        [{"to": 0, "mode": "fast"}, {"to": 100, "mode": "off"}],
        [{"to": 100, "mode": "pv_min", "min_current": 5}],
        [{"to": 100, "mode": "fast", "current": 40}],
        [{"to": 100, "mode": "pv_only", "grid_allowance": 1001}],
        [{"to": 100, "mode": "pv_min", "grid_allowance": -1500}],
        [{"to": 100, "mode": "pv_min", "grid_allowance": 12.5}],
        [{"to": 99.5, "mode": "fast"}, {"to": 100, "mode": "off"}],
        [{"to": True, "mode": "fast"}],
        [{"to": 100}],
        ["x"],
        [{"to": i + 1, "mode": "off"} for i in range(10)] + [{"to": 100, "mode": "off"}],
    ],
)
def test_invalid_plans_are_rejected(raw):
    with pytest.raises(PlanError):
        validate_plan(raw)


def test_numeric_strings_and_empty_currents_are_accepted():
    plan = validate_plan(
        [{"to": "40", "mode": "pv_min", "min_current": "8", "current": ""},
         {"to": 100.0, "mode": "off", "current": None}]
    )
    assert plan[0].to == 40 and plan[0].min_current == 8 and plan[0].current is None
    assert plan[1].to == 100


@pytest.mark.parametrize(
    ("soc", "expected"),
    [(0, 0), (29, 0), (29.9, 0), (30, 1), (59, 1), (60, 2), (80, 3), (89, 3),
     (90, 4), (100, 4), (120, 4), (-5, 0)],
)
def test_segment_for_soc(soc, expected):
    assert segment_index_for_soc(validate_plan(DEFAULT_PLAN), soc) == expected


def test_boundary_hysteresis_only_applies_downwards():
    plan = validate_plan(DEFAULT_PLAN)
    # Charging up: switching is immediate at the boundary.
    assert segment_index_for_soc(plan, 30, previous_index=0) == 1
    # Dropping just under the boundary keeps the upper segment...
    assert segment_index_for_soc(plan, 29.5, previous_index=1) == 1
    assert segment_index_for_soc(plan, 29, previous_index=1) == 1
    # ...until it is a full percent below.
    assert segment_index_for_soc(plan, 28.9, previous_index=1) == 0
    # A jump across several segments is never held back.
    assert segment_index_for_soc(plan, 29.5, previous_index=3) == 0
    # A stale index from a longer, older plan is ignored.
    assert segment_index_for_soc(plan, 29.5, previous_index=9) == 0


def test_grid_allowance_is_kept_only_where_it_means_something():
    plan = validate_plan(
        [{"to": 30, "mode": "fast", "grid_allowance": 200},
         {"to": 60, "mode": "pv_min", "grid_allowance": "150"},
         {"to": 80, "mode": "pv_only", "grid_allowance": -200},
         {"to": 100, "mode": "pv_only", "grid_allowance": 0}]
    )
    assert [s.grid_allowance for s in plan] == [None, 150, -200, None]
    assert plan_as_dicts(plan) == [
        {"to": 30, "mode": "fast"},
        {"to": 60, "mode": "pv_min", "grid_allowance": 150},
        {"to": 80, "mode": "pv_only", "grid_allowance": -200},
        {"to": 100, "mode": "pv_only"},
    ]
