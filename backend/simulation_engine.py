"""
Applies a deposit or withdrawal to a market snapshot and returns projected metrics.

Borrowed is held constant — supply-side only simulation.

APY strategy:
  "Before" values come directly from the live market data (actual on-chain rates).
  "After" values are computed by applying the rate model's sensitivity (delta) to
  the actual baseline. This gives an accurate starting point and a plausible
  projection without requiring the model to perfectly match each market's
  bespoke rate curve.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from data_fetcher import MarketData
from rate_model import compute_borrow_apy, compute_supply_apy


@dataclass
class SimulationResult:
    utilization_before: float
    supply_apy_before: float
    borrow_apy_before: float
    idle_before: float
    supplied_before: float

    utilization_after: float
    supply_apy_after: float
    borrow_apy_after: float
    idle_after: float
    supplied_after: float

    utilization_delta: float
    supply_apy_delta: float
    borrow_apy_delta: float
    idle_delta: float

    action: str
    amount: float
    loan_asset: str

    def to_dict(self) -> dict:
        return {
            "utilization_before": self.utilization_before,
            "supply_apy_before": self.supply_apy_before,
            "borrow_apy_before": self.borrow_apy_before,
            "idle_before": self.idle_before,
            "supplied_before": self.supplied_before,
            "utilization_after": self.utilization_after,
            "supply_apy_after": self.supply_apy_after,
            "borrow_apy_after": self.borrow_apy_after,
            "idle_after": self.idle_after,
            "supplied_after": self.supplied_after,
            "utilization_delta": self.utilization_delta,
            "supply_apy_delta": self.supply_apy_delta,
            "borrow_apy_delta": self.borrow_apy_delta,
            "idle_delta": self.idle_delta,
            "action": self.action,
            "amount": self.amount,
            "loan_asset": self.loan_asset,
        }


def simulate(
    market: MarketData,
    action: Literal["deposit", "withdraw"],
    amount: float,
) -> SimulationResult:
    if amount < 0:
        raise ValueError("amount must be non-negative")

    supplied_before = market.total_supplied
    borrowed = market.total_borrowed

    if action == "deposit":
        supplied_after = supplied_before + amount
    else:
        capped = min(amount, market.idle_liquidity)
        supplied_after = supplied_before - capped

    supplied_after = max(borrowed, supplied_after)

    util_before = min(borrowed / supplied_before, 1.0) if supplied_before > 0 else 0.0
    util_after  = min(borrowed / supplied_after,  1.0) if supplied_after  > 0 else 0.0

    asset = market.loan_asset

    # "Before" = actual on-chain rates (source of truth)
    supply_apy_before = market.supply_apy
    borrow_apy_before = market.borrow_apy

    # "After" uses proportionally-scaled rate model deltas.
    #
    # Each Morpho market has its own bespoke rate curve parameters set by its
    # curator. Our generic kinked model may have very different absolute values
    # (e.g. wstETH/USDC has a flat actual curve vs our steep generic USDC one).
    #
    # Instead of using raw deltas (which can exceed the actual rate entirely),
    # we scale the model delta by the ratio of actual to model at the current
    # utilization. This preserves the model's directional sensitivity while
    # keeping projections proportional to the real rate level.
    #
    #   scale     = actual_apy / model_apy_at_current_util
    #   apy_after = actual_apy + model_delta * scale
    model_supply_before = compute_supply_apy(util_before, asset)
    model_supply_after  = compute_supply_apy(util_after,  asset)
    model_borrow_before = compute_borrow_apy(util_before, asset)
    model_borrow_after  = compute_borrow_apy(util_after,  asset)

    supply_scale = (supply_apy_before / model_supply_before) if model_supply_before > 0 else 1.0
    borrow_scale = (borrow_apy_before / model_borrow_before) if model_borrow_before > 0 else 1.0

    supply_apy_after = max(0.0, supply_apy_before + (model_supply_after - model_supply_before) * supply_scale)
    borrow_apy_after = max(0.0, borrow_apy_before + (model_borrow_after - model_borrow_before) * borrow_scale)

    supply_apy_delta = supply_apy_after - supply_apy_before
    borrow_apy_delta = borrow_apy_after - borrow_apy_before
    idle_before = supplied_before - borrowed
    idle_after  = supplied_after  - borrowed

    return SimulationResult(
        utilization_before=util_before,
        supply_apy_before=supply_apy_before,
        borrow_apy_before=borrow_apy_before,
        idle_before=idle_before,
        supplied_before=supplied_before,
        utilization_after=util_after,
        supply_apy_after=supply_apy_after,
        borrow_apy_after=borrow_apy_after,
        idle_after=idle_after,
        supplied_after=supplied_after,
        utilization_delta=util_after - util_before,
        supply_apy_delta=supply_apy_delta,
        borrow_apy_delta=borrow_apy_delta,
        idle_delta=idle_after - idle_before,
        action=action,
        amount=amount,
        loan_asset=asset,
    )
