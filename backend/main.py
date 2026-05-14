"""
FastAPI backend for the Adaptive Lending Market Simulator.

Endpoints:
  GET  /health                         — liveness check
  GET  /markets                        — list markets (live or sample)
  POST /simulate                       — single deposit/withdraw simulation
  GET  /rl/recommend/{market_id}       — Q-learning recommended action + Q-values
  GET  /rl/episode/{market_id}         — multi-step greedy episode trajectory
"""

from __future__ import annotations

import logging
from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from data_fetcher import get_markets, MarketData, fetch_positions
from simulation_engine import simulate
from recommendation_engine import generate_recommendations
from rl_agent import get_agent, run_episode

logging.basicConfig(level=logging.INFO)

app = FastAPI(title="Lending Market Simulator", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

# ── market cache ──────────────────────────────────────────────────────────────

_markets_cache: list[MarketData] = []
_data_source: str = "sample"


def _ensure_markets() -> None:
    global _markets_cache, _data_source
    if not _markets_cache:
        _markets_cache, _data_source = get_markets(use_live=True)


def _get_market(market_id: str) -> MarketData:
    _ensure_markets()
    m = next((m for m in _markets_cache if m.id == market_id), None)
    if m is None:
        raise HTTPException(status_code=404, detail=f"Market '{market_id}' not found")
    return m


# ── standard routes ───────────────────────────────────────────────────────────

@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/markets")
def list_markets(live: bool = True) -> dict:
    global _markets_cache, _data_source
    _markets_cache, _data_source = get_markets(use_live=live)
    return {
        "source": _data_source,
        "count": len(_markets_cache),
        "markets": [m.to_dict() for m in _markets_cache],
    }


class SimulateRequest(BaseModel):
    market_id: str
    action: Literal["deposit", "withdraw"]
    amount: float = Field(gt=0)


@app.post("/simulate")
def simulate_market(req: SimulateRequest) -> dict:
    market = _get_market(req.market_id)
    result = simulate(market, req.action, req.amount)
    recs = generate_recommendations(market, result)
    return {
        "market": market.to_dict(),
        "simulation": result.to_dict(),
        "recommendations": [r.to_dict() for r in recs],
    }


# ── Positions route ───────────────────────────────────────────────────────────

@app.get("/positions/{market_id:path}")
def get_positions(market_id: str) -> dict:
    """
    Return top 5 suppliers and top 5 borrowers for the given market,
    fetched live from the Morpho Blue API.
    Also enriches the response with the market's total supply/borrow USD
    so the frontend can compute each position's share of the pool.
    """
    market = _get_market(market_id)          # validates market_id is one of our 3
    positions = fetch_positions(market_id)

    if positions is None:
        # Graceful degradation: return empty lists rather than 500
        return {
            "market_id": market_id,
            "total_supplied": market.total_supplied,
            "total_borrowed": market.total_borrowed,
            "top_suppliers": [],
            "top_borrowers": [],
            "source": "unavailable",
        }

    result = positions.to_dict()
    # Use market totals from the cached market data (more accurate than summing positions)
    result["total_supplied"] = market.total_supplied
    result["total_borrowed"] = market.total_borrowed
    result["source"] = "live"
    return result


# ── RL routes ─────────────────────────────────────────────────────────────────

@app.get("/rl/recommend/{market_id:path}")
def rl_recommend(market_id: str) -> dict:
    """
    Return the Q-learning agent's recommended action for the current market state.
    Also returns the full Q-value vector so the frontend can render a policy chart.
    """
    market = _get_market(market_id)
    agent = get_agent()

    idle_ratio = market.idle_liquidity / market.total_supplied if market.total_supplied > 0 else 0.0
    rec = agent.recommend(
        util=market.utilization,
        supply_apy=market.supply_apy,
        competitor_apy=market.competitor_supply_apy,
        idle_ratio=idle_ratio,
    )
    return {"market_id": market_id, **rec}


@app.get("/rl/episode/{market_id:path}")
def rl_episode(
    market_id: str,
    n_steps: int = Query(default=10, ge=5, le=20),
    seed: int = Query(default=42),
) -> dict:
    """
    Run a greedy episode from the current market state and return the full trajectory.
    The agent takes its best action at each step; borrower demand evolves stochastically.
    """
    market = _get_market(market_id)
    steps = run_episode(market, n_steps=n_steps, seed=seed)
    total_reward = round(sum(s.reward for s in steps), 3)

    return {
        "market_id": market_id,
        "market_name": market.name,
        "n_steps": n_steps,
        "seed": seed,
        "initial_state": {
            "utilization": market.utilization,
            "supply_apy": market.supply_apy,
            "borrow_apy": market.borrow_apy,
            "idle_ratio": market.idle_liquidity / market.total_supplied if market.total_supplied > 0 else 0.0,
        },
        "steps": [s.to_dict() for s in steps],
        "total_reward": total_reward,
    }
