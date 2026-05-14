"use client";

import { useState, useCallback, useEffect } from "react";
import type { MarketData, SimulateResponse, SimulationStatus, Action } from "@/lib/types";
import { fetchMarkets, runSimulation } from "@/lib/api";

interface SimulationState {
  markets: MarketData[];
  dataSource: string;
  marketsLoading: boolean;
  marketsError: string | null;

  selectedMarketId: string | null;
  action: Action;
  amount: string;

  status: SimulationStatus;
  result: SimulateResponse | null;
  error: string | null;
}

const INITIAL: SimulationState = {
  markets: [],
  dataSource: "",
  marketsLoading: true,
  marketsError: null,
  selectedMarketId: null,
  action: "deposit",
  amount: "",
  status: "idle",
  result: null,
  error: null,
};

/** Default amount: 5% of the market's total supply, rounded to a clean integer. */
function defaultAmount(market: MarketData): string {
  return String(Math.round(market.total_supplied * 0.05));
}

export function useSimulation() {
  const [state, setState] = useState<SimulationState>(INITIAL);

  // Run a simulation directly with explicit values (no dependency on stale state).
  const runWith = useCallback(
    async (marketId: string, action: Action, amount: string) => {
      const parsed = parseFloat(amount);
      if (!marketId || isNaN(parsed) || parsed <= 0) return;

      setState((s) => ({ ...s, status: "loading", error: null }));
      try {
        const result = await runSimulation(marketId, action, parsed);
        setState((s) => ({ ...s, status: "success", result }));
      } catch (err) {
        setState((s) => ({
          ...s,
          status: "error",
          error: err instanceof Error ? err.message : "Simulation failed",
        }));
      }
    },
    [],
  );

  const loadMarkets = useCallback(async (live: boolean) => {
    setState((s) => ({ ...s, marketsLoading: true, marketsError: null }));
    try {
      const data = await fetchMarkets(live);
      const firstMarket = data.markets[0] ?? null;
      const amount = firstMarket ? defaultAmount(firstMarket) : "";

      setState((s) => ({
        ...s,
        markets: data.markets,
        dataSource: data.source,
        marketsLoading: false,
        selectedMarketId: firstMarket?.id ?? null,
        amount,
      }));

      // Auto-run simulation for the first market immediately after load.
      if (firstMarket) {
        runWith(firstMarket.id, "deposit", amount);
      }
    } catch (err) {
      setState((s) => ({
        ...s,
        marketsLoading: false,
        marketsError: err instanceof Error ? err.message : "Failed to load markets",
      }));
    }
  }, [runWith]);

  useEffect(() => { loadMarkets(true); }, [loadMarkets]);

  // Public simulate — uses current state values.
  const simulate = useCallback(async () => {
    const { selectedMarketId, action, amount } = state;
    runWith(selectedMarketId ?? "", action, amount);
  }, [state, runWith]);

  const setMarket = useCallback((id: string) => {
    setState((s) => {
      const market = s.markets.find((m) => m.id === id);
      const amount = market ? defaultAmount(market) : s.amount;
      // Auto-run simulation for the newly selected market
      if (market) runWith(id, s.action, amount);
      return { ...s, selectedMarketId: id, amount, status: "idle", result: null };
    });
  }, [runWith]);

  const setAction = useCallback((action: Action) => {
    setState((s) => ({ ...s, action, status: "idle", result: null }));
  }, []);

  const setAmount = useCallback((amount: string) => {
    setState((s) => ({ ...s, amount }));
  }, []);

  const selectedMarket = state.markets.find((m) => m.id === state.selectedMarketId) ?? null;

  return {
    ...state,
    selectedMarket,
    simulate,
    setMarket,
    setAction,
    setAmount,
    loadMarkets,
  };
}
