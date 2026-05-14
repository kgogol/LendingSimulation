"use client";

import { useState, useCallback } from "react";
import type { RlRecommendation, RlEpisodeResponse } from "@/lib/types";
import { fetchRlRecommendation, fetchRlEpisode } from "@/lib/api";

type RlStatus = "idle" | "loading" | "success" | "error";

interface RlState {
  recommendation: RlRecommendation | null;
  episode: RlEpisodeResponse | null;
  status: RlStatus;
  error: string | null;
  seed: number;
}

export function useRl() {
  const [state, setState] = useState<RlState>({
    recommendation: null,
    episode: null,
    status: "idle",
    error: null,
    seed: 42,
  });

  const load = useCallback(async (marketId: string, seed?: number) => {
    const usedSeed = seed ?? state.seed;
    setState((s) => ({ ...s, status: "loading", error: null, seed: usedSeed }));
    try {
      const [rec, ep] = await Promise.all([
        fetchRlRecommendation(marketId),
        fetchRlEpisode(marketId, 10, usedSeed),
      ]);
      setState((s) => ({ ...s, recommendation: rec, episode: ep, status: "success" }));
    } catch (err) {
      setState((s) => ({
        ...s,
        status: "error",
        error: err instanceof Error ? err.message : "RL request failed",
      }));
    }
  }, [state.seed]);

  const reroll = useCallback((marketId: string) => {
    const newSeed = Math.floor(Math.random() * 10000);
    load(marketId, newSeed);
  }, [load]);

  return { ...state, load, reroll };
}
