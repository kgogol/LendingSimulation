"""
Kinked interest rate model.

Two-segment linear model parameterised by a target utilization (kink point).
Below the kink, rates rise gradually. Above the kink, rates rise steeply to
discourage further borrowing and protect remaining liquidity.
"""

from dataclasses import dataclass


@dataclass
class RateModelParams:
    base_rate: float = 0.0
    slope1: float = 0.08
    slope2: float = 0.80
    kink: float = 0.85


RATE_PARAMS: dict[str, RateModelParams] = {
    "USDC":    RateModelParams(base_rate=0.005, slope1=0.08, slope2=0.75, kink=0.85),
    "USDT":    RateModelParams(base_rate=0.005, slope1=0.07, slope2=0.70, kink=0.85),
    "DAI":     RateModelParams(base_rate=0.005, slope1=0.07, slope2=0.70, kink=0.85),
    "WETH":    RateModelParams(base_rate=0.002, slope1=0.05, slope2=0.55, kink=0.80),
    "DEFAULT": RateModelParams(),
}


def _get_params(loan_asset: str) -> RateModelParams:
    return RATE_PARAMS.get(loan_asset.upper(), RATE_PARAMS["DEFAULT"])


def compute_borrow_apy(utilization: float, loan_asset: str = "USDC") -> float:
    utilization = max(0.0, min(utilization, 1.0))
    p = _get_params(loan_asset)
    if utilization <= p.kink:
        return p.base_rate + p.slope1 * (utilization / p.kink)
    excess = (utilization - p.kink) / (1.0 - p.kink)
    return p.base_rate + p.slope1 + p.slope2 * excess


def compute_supply_apy(utilization: float, loan_asset: str = "USDC") -> float:
    return compute_borrow_apy(utilization, loan_asset) * utilization
