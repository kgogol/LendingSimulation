"""
Market data ingestion layer.

Fetches the 3 pinned Morpho Blue markets from the Morpho GraphQL API.
Falls back to bundled sample JSON if the API is unreachable.

Pinned markets (Ethereum mainnet):
  0xef2c...  mF-ONE / USDC
  0xe83d...  AA FalconX USDC / USDC
  0x7e58...  wstETH / USDC
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import requests

logger = logging.getLogger(__name__)

SAMPLE_DATA_PATH = Path(__file__).parent / "data" / "sample_markets.json"

# Morpho Blue GraphQL endpoint (same one used across Morpho ecosystem tooling)
MORPHO_ENDPOINT = "https://blue-api.morpho.org/graphql"

# The 3 markets we care about — identified by their on-chain market ID
PINNED_MARKET_IDS = [
    "0xef2c308b5abecf5c8750a1aa82b47c558005feb7a03f4f8e1ad682d71ac8d0ba",  # mF-ONE / USDC
    "0xe83d72fa5b00dcd46d9e0e860d95aa540d5ec106da5833108a9f826f21f36f52",  # AA FalconX USDC / USDC
    "0x7e585a933ffe8443c371b4f8cfeb4430f5f6a14c2f32a898c26662c67a1cb8b8",  # wstETH / USDC
]

# Competitor benchmark: approximate USDC supply APY on Aave v3 Ethereum
COMPETITOR_SUPPLY_APY = 0.045

# Query uses marketId_in (uniqueKey is deprecated as of 2026-03-30).
# supplyAssetsUsd / borrowAssetsUsd give USD equivalents directly — no
# manual decimal conversion needed.
MORPHO_QUERY = """
query {
  markets(where: { uniqueKey_in: %s }) {
    items {
      marketId
      loanAsset  { symbol decimals }
      collateralAsset { symbol }
      morphoBlue { chain { network } }
      state {
        supplyAssetsUsd
        borrowAssetsUsd
        utilization
        supplyApy
        borrowApy
      }
    }
  }
}
""" % json.dumps(PINNED_MARKET_IDS)


# ── Data model ────────────────────────────────────────────────────────────────

@dataclass
class MarketData:
    id: str
    name: str
    collateral_asset: str
    loan_asset: str
    chain: str
    protocol: str
    total_supplied: float    # USD
    total_borrowed: float    # USD
    utilization: float       # 0.0 – 1.0
    supply_apy: float        # decimal, e.g. 0.05 = 5%
    borrow_apy: float
    idle_liquidity: float    # USD
    competitor_supply_apy: float = COMPETITOR_SUPPLY_APY
    source: str = "sample"
    idle_ratio: float = field(init=False)

    def __post_init__(self) -> None:
        self.idle_ratio = (
            self.idle_liquidity / self.total_supplied if self.total_supplied > 0 else 0.0
        )

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "collateral_asset": self.collateral_asset,
            "loan_asset": self.loan_asset,
            "chain": self.chain,
            "protocol": self.protocol,
            "total_supplied": self.total_supplied,
            "total_borrowed": self.total_borrowed,
            "utilization": self.utilization,
            "supply_apy": self.supply_apy,
            "borrow_apy": self.borrow_apy,
            "idle_liquidity": self.idle_liquidity,
            "idle_ratio": self.idle_ratio,
            "competitor_supply_apy": self.competitor_supply_apy,
            "source": self.source,
        }


# ── Parsers ───────────────────────────────────────────────────────────────────

def _clean_symbol(symbol: str) -> str:
    """Make collateral symbols display-friendly."""
    return symbol.replace("AA_", "AA ").replace("_", " ")


def _parse_morpho_response(data: dict[str, Any]) -> list[MarketData]:
    markets: list[MarketData] = []
    items = data.get("data", {}).get("markets", {}).get("items", [])

    for item in items:
        try:
            state = item.get("state") or {}
            supplied_usd = float(state.get("supplyAssetsUsd") or 0)
            borrowed_usd = float(state.get("borrowAssetsUsd") or 0)
            if supplied_usd == 0:
                continue

            loan    = (item.get("loanAsset")       or {}).get("symbol", "?")
            collat  = (item.get("collateralAsset")  or {}).get("symbol", "?")
            network = (
                item.get("morphoBlue", {})
                    .get("chain", {})
                    .get("network", "Ethereum")
                    .capitalize()
            )
            market_id = item.get("marketId") or item.get("uniqueKey", "")

            markets.append(MarketData(
                id=market_id,
                name=f"{_clean_symbol(collat)} / {loan}",
                collateral_asset=_clean_symbol(collat),
                loan_asset=loan,
                chain=network,
                protocol="Morpho",
                total_supplied=supplied_usd,
                total_borrowed=borrowed_usd,
                utilization=float(state.get("utilization") or 0),
                supply_apy=float(state.get("supplyApy") or 0),
                borrow_apy=float(state.get("borrowApy") or 0),
                idle_liquidity=supplied_usd - borrowed_usd,
                competitor_supply_apy=COMPETITOR_SUPPLY_APY,
                source="live",
            ))
        except (KeyError, TypeError, ValueError) as exc:
            logger.warning("Skipping malformed market: %s", exc)

    # Preserve pinned order
    order = {mid: i for i, mid in enumerate(PINNED_MARKET_IDS)}
    markets.sort(key=lambda m: order.get(m.id, 99))
    return markets


# ── Fetchers ──────────────────────────────────────────────────────────────────

def fetch_morpho_markets(timeout: int = 8) -> list[MarketData] | None:
    """
    Query the Morpho Blue API for the 3 pinned markets.
    Returns None on any failure so the caller can fall back gracefully.
    """
    try:
        resp = requests.post(
            MORPHO_ENDPOINT,
            json={"query": MORPHO_QUERY},
            timeout=timeout,
            headers={"Content-Type": "application/json"},
        )
        resp.raise_for_status()
        payload = resp.json()

        if payload.get("errors"):
            logger.warning("Morpho API returned errors: %s", payload["errors"])
            return None

        markets = _parse_morpho_response(payload)
        if markets:
            logger.info("Fetched %d markets from Morpho API", len(markets))
            return markets

    except Exception as exc:
        logger.warning("Morpho API fetch failed: %s", exc)
    return None


def load_sample_markets() -> list[MarketData]:
    """Load bundled sample market data (mirrors the 3 pinned markets)."""
    with open(SAMPLE_DATA_PATH) as f:
        raw: list[dict] = json.load(f)

    markets = []
    for item in raw:
        supplied = float(item["total_supplied"])
        borrowed = float(item["total_borrowed"])
        markets.append(MarketData(
            id=item["id"],
            name=item["name"],
            collateral_asset=item["collateral_asset"],
            loan_asset=item["loan_asset"],
            chain=item["chain"],
            protocol=item.get("protocol", "Morpho"),
            total_supplied=supplied,
            total_borrowed=borrowed,
            utilization=float(item["utilization"]),
            supply_apy=float(item["supply_apy"]),
            borrow_apy=float(item["borrow_apy"]),
            idle_liquidity=float(item["idle_liquidity"]),
            competitor_supply_apy=float(item.get("competitor_supply_apy", COMPETITOR_SUPPLY_APY)),
            source="sample",
        ))
    return markets


# ── Positions data model ──────────────────────────────────────────────────────

@dataclass
class Position:
    address: str
    supply_usd: float
    borrow_usd: float
    collateral_usd: float

    def to_dict(self) -> dict:
        return {
            "address": self.address,
            "supply_usd": self.supply_usd,
            "borrow_usd": self.borrow_usd,
            "collateral_usd": self.collateral_usd,
        }


@dataclass
class PositionsData:
    market_id: str
    top_suppliers: list[Position]
    top_borrowers: list[Position]
    total_supplied: float
    total_borrowed: float

    def to_dict(self) -> dict:
        return {
            "market_id": self.market_id,
            "total_supplied": self.total_supplied,
            "total_borrowed": self.total_borrowed,
            "top_suppliers": [p.to_dict() for p in self.top_suppliers],
            "top_borrowers": [p.to_dict() for p in self.top_borrowers],
        }


def _positions_query(market_id: str) -> str:
    ids = json.dumps([market_id])
    return """
query {
  suppliers: marketPositions(
    where: { marketUniqueKey_in: %s }
    orderBy: SupplyShares
    orderDirection: Desc
    first: 7
  ) {
    items {
      user { address }
      state { supplyAssetsUsd }
    }
  }
  borrowers: marketPositions(
    where: { marketUniqueKey_in: %s }
    orderBy: BorrowShares
    orderDirection: Desc
    first: 7
  ) {
    items {
      user { address }
      state { borrowAssetsUsd collateralUsd borrowShares }
    }
  }
}
""" % (ids, ids)


def fetch_positions(market_id: str, timeout: int = 8) -> PositionsData | None:
    """
    Fetch the top 5 suppliers and top 5 borrowers for a given market.
    Returns None on failure so the caller can handle gracefully.
    """
    # Find market totals from cache (best-effort; used for % calculations)
    total_supplied = 0.0
    total_borrowed = 0.0

    query = _positions_query(market_id)
    try:
        resp = requests.post(
            MORPHO_ENDPOINT,
            json={"query": query},
            timeout=timeout,
            headers={"Content-Type": "application/json"},
        )
        resp.raise_for_status()
        payload = resp.json()

        if payload.get("errors"):
            logger.warning("Morpho positions API errors: %s", payload["errors"])
            return None

        data = payload.get("data", {})

        suppliers: list[Position] = []
        for item in (data.get("suppliers") or {}).get("items", []):
            usd = float((item.get("state") or {}).get("supplyAssetsUsd") or 0)
            if usd <= 0:
                continue
            total_supplied = max(total_supplied, usd)  # rough floor; overridden below
            suppliers.append(Position(
                address=(item.get("user") or {}).get("address", "0x???"),
                supply_usd=usd,
                borrow_usd=0.0,
                collateral_usd=0.0,
            ))

        borrowers: list[Position] = []
        for item in (data.get("borrowers") or {}).get("items", []):
            state = item.get("state") or {}
            borrow_usd = float(state.get("borrowAssetsUsd") or 0)
            collat_usd = float(state.get("collateralUsd") or 0)
            if borrow_usd <= 0:
                continue
            borrowers.append(Position(
                address=(item.get("user") or {}).get("address", "0x???"),
                supply_usd=0.0,
                borrow_usd=borrow_usd,
                collateral_usd=collat_usd,
            ))

        logger.info(
            "Fetched %d suppliers, %d borrowers for market %s",
            len(suppliers), len(borrowers), market_id[:10],
        )
        return PositionsData(
            market_id=market_id,
            top_suppliers=suppliers[:5],
            top_borrowers=borrowers[:5],
            total_supplied=total_supplied,
            total_borrowed=total_borrowed,
        )

    except Exception as exc:
        logger.warning("Positions fetch failed for %s: %s", market_id[:10], exc)
        return None


def get_markets(use_live: bool = True) -> tuple[list[MarketData], str]:
    """
    Main entry point. Tries live API first, falls back to sample JSON.

    Returns:
        (list[MarketData], source_label)  where source_label is "live" or "sample"
    """
    if use_live:
        live = fetch_morpho_markets()
        if live:
            return live, "live"

    return load_sample_markets(), "sample"
