"""Rule-based recommendation engine."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Callable

from data_fetcher import MarketData
from simulation_engine import SimulationResult

UTIL_STRESS_CRITICAL = 0.97
UTIL_STRESS_HIGH = 0.92
UTIL_LOW = 0.50
UTIL_VERY_LOW = 0.35
IDLE_RATIO_HIGH = 0.30
APY_BELOW_COMPETITOR = -0.005
BORROW_APY_HIGH = 0.12


@dataclass
class Recommendation:
    severity: str   # "critical" | "warning" | "info"
    title: str
    detail: str

    def to_dict(self) -> dict:
        return {"severity": self.severity, "title": self.title, "detail": self.detail}


Rule = Callable[[MarketData, SimulationResult], Recommendation | None]
_rules: list[Rule] = []


def _rule(fn: Rule) -> Rule:
    _rules.append(fn)
    return fn


@_rule
def rule_liquidity_stress(m: MarketData, r: SimulationResult) -> Recommendation | None:
    if r.utilization_after >= UTIL_STRESS_CRITICAL:
        return Recommendation("critical", "Critical liquidity stress",
            f"Projected utilization {r.utilization_after:.1%} leaves almost no buffer. Add liquidity immediately.")
    if r.utilization_after >= UTIL_STRESS_HIGH:
        return Recommendation("warning", "High utilization — monitor closely",
            f"Utilization at {r.utilization_after:.1%} is approaching stress levels.")
    return None


@_rule
def rule_idle_capital(m: MarketData, r: SimulationResult) -> Recommendation | None:
    ratio = r.idle_after / r.supplied_after if r.supplied_after > 0 else 0
    if ratio > IDLE_RATIO_HIGH:
        return Recommendation("warning", "Excess idle capital",
            f"{ratio:.1%} of supplied capital is idle. Consider withdrawing to improve APY competitiveness.")
    return None


@_rule
def rule_low_utilization(m: MarketData, r: SimulationResult) -> Recommendation | None:
    if r.utilization_after < UTIL_VERY_LOW:
        return Recommendation("warning", "Very low utilization",
            f"Utilization at {r.utilization_after:.1%}. Supply APY is severely compressed; lenders may exit.")
    if r.utilization_after < UTIL_LOW:
        return Recommendation("info", "Below-target utilization",
            f"Utilization at {r.utilization_after:.1%}. Supply APY is subdued.")
    return None


@_rule
def rule_apy_vs_competitor(m: MarketData, r: SimulationResult) -> Recommendation | None:
    if m.competitor_supply_apy <= 0:
        return None
    gap = r.supply_apy_after - m.competitor_supply_apy
    if gap < APY_BELOW_COMPETITOR:
        return Recommendation("warning", "Supply APY below competitor average",
            f"Projected supply APY ({r.supply_apy_after:.2%}) is {abs(gap):.2%} below competitor benchmark ({m.competitor_supply_apy:.2%}).")
    return None


@_rule
def rule_borrow_apy_high(m: MarketData, r: SimulationResult) -> Recommendation | None:
    if r.borrow_apy_after >= BORROW_APY_HIGH:
        return Recommendation("warning", "Borrow APY may discourage demand",
            f"Projected borrow APY ({r.borrow_apy_after:.2%}) is elevated. High borrow costs suppress new borrowing.")
    return None


@_rule
def rule_withdraw_capped(m: MarketData, r: SimulationResult) -> Recommendation | None:
    if r.action == "withdraw" and r.amount > m.idle_liquidity:
        return Recommendation("critical", "Withdrawal capped at idle liquidity",
            f"Requested {r.amount:,.0f} exceeds idle liquidity {m.idle_liquidity:,.0f}. Simulation used maximum withdrawable amount.")
    return None


@_rule
def rule_healthy(m: MarketData, r: SimulationResult) -> Recommendation | None:
    u = r.utilization_after
    if 0.60 <= u <= 0.88:
        gap = r.supply_apy_after - m.competitor_supply_apy
        if gap >= 0 or m.competitor_supply_apy == 0:
            return Recommendation("info", "Market in healthy operating range",
                f"Utilization ({u:.1%}) is within the 60–88% optimal band. Rates are competitive.")
    return None


def generate_recommendations(market: MarketData, result: SimulationResult) -> list[Recommendation]:
    order = {"critical": 0, "warning": 1, "info": 2}
    triggered = [r for rule in _rules if (r := rule(market, result)) is not None]
    return sorted(triggered, key=lambda r: order[r.severity])
