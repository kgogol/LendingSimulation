import type { MarketData, SimulateResponse, RlRecommendation, RlEpisodeResponse, PositionsResponse } from "./types";

const BASE = "/api/backend";

export async function fetchMarkets(live = true): Promise<{ markets: MarketData[]; source: string }> {
  const res = await fetch(`${BASE}/markets?live=${live}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to fetch markets: ${res.status}`);
  return res.json();
}

export async function fetchRlRecommendation(marketId: string): Promise<RlRecommendation> {
  const res = await fetch(`${BASE}/rl/recommend/${encodeURIComponent(marketId)}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`RL recommend failed: ${res.status}`);
  return res.json();
}

export async function fetchRlEpisode(
  marketId: string,
  nSteps = 10,
  seed = 42,
): Promise<RlEpisodeResponse> {
  const res = await fetch(
    `${BASE}/rl/episode/${encodeURIComponent(marketId)}?n_steps=${nSteps}&seed=${seed}`,
    { cache: "no-store" },
  );
  if (!res.ok) throw new Error(`RL episode failed: ${res.status}`);
  return res.json();
}

export async function fetchPositions(marketId: string): Promise<PositionsResponse> {
  const res = await fetch(`${BASE}/positions/${encodeURIComponent(marketId)}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Positions fetch failed: ${res.status}`);
  return res.json();
}

export async function runSimulation(
  marketId: string,
  action: "deposit" | "withdraw",
  amount: number
): Promise<SimulateResponse> {
  const res = await fetch(`${BASE}/simulate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ market_id: marketId, action, amount }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail ?? `Simulation failed: ${res.status}`);
  }
  return res.json();
}
