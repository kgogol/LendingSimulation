export interface MarketData {
  id: string;
  name: string;
  collateral_asset: string;
  loan_asset: string;
  chain: string;
  protocol: string;
  total_supplied: number;
  total_borrowed: number;
  utilization: number;
  supply_apy: number;
  borrow_apy: number;
  idle_liquidity: number;
  idle_ratio: number;
  competitor_supply_apy: number;
  source: "live" | "sample";
}

export interface SimulationResult {
  utilization_before: number;
  supply_apy_before: number;
  borrow_apy_before: number;
  idle_before: number;
  supplied_before: number;

  utilization_after: number;
  supply_apy_after: number;
  borrow_apy_after: number;
  idle_after: number;
  supplied_after: number;

  utilization_delta: number;
  supply_apy_delta: number;
  borrow_apy_delta: number;
  idle_delta: number;

  action: "deposit" | "withdraw";
  amount: number;
  loan_asset: string;
}

export interface Recommendation {
  severity: "critical" | "warning" | "info";
  title: string;
  detail: string;
}

export interface SimulateResponse {
  market: MarketData;
  simulation: SimulationResult;
  recommendations: Recommendation[];
}

export type Action = "deposit" | "withdraw";

export type SimulationStatus = "idle" | "loading" | "success" | "error";

// ── RL types ──────────────────────────────────────────────────────────────────

export interface QValueEntry {
  action: string;
  label: string;
  q_raw: number;
  q_norm: number;   // 0–1 normalised for display
  is_best: boolean;
}

export interface RlRecommendation {
  market_id: string;
  recommended_action: string;
  recommended_label: string;
  action_index: number;
  confidence: number;
  state: { util_bucket: number; apy_gap_bucket: number; idle_bucket: number };
  q_values: QValueEntry[];
}

export interface RlEpisodeStep {
  step: number;
  action: string;
  action_label: string;
  supplied: number;
  borrowed: number;
  utilization: number;
  supply_apy: number;
  borrow_apy: number;
  idle_ratio: number;
  reward: number;
}

// ── Positions types ───────────────────────────────────────────────────────────

export interface Position {
  address: string;
  supply_usd: number;
  borrow_usd: number;
  collateral_usd: number;
}

export interface PositionsResponse {
  market_id: string;
  total_supplied: number;
  total_borrowed: number;
  top_suppliers: Position[];
  top_borrowers: Position[];
  source: "live" | "unavailable";
}

export interface RlEpisodeResponse {
  market_id: string;
  market_name: string;
  n_steps: number;
  seed: number;
  initial_state: {
    utilization: number;
    supply_apy: number;
    borrow_apy: number;
    idle_ratio: number;
  };
  steps: RlEpisodeStep[];
  total_reward: number;
}
