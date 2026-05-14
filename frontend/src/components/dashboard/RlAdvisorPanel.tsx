"use client";

import { Shuffle, Brain } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Cell, ReferenceLine,
  LineChart, Line, Legend, ResponsiveContainer,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LoadingState } from "@/components/common/LoadingState";
import { cn, formatPct } from "@/lib/utils";
import type { RlRecommendation, RlEpisodeResponse } from "@/lib/types";

// ── colour tokens matching MarketCharts ──────────────────────────────────────
const BLUE    = "#3b82f6";
const SLATE   = "#94a3b8";
const EMERALD = "#10b981";
const AMBER   = "#f59e0b";

const UTIL_KINK = 0.85;

// ── utility bucket labels ─────────────────────────────────────────────────────
const UTIL_LABELS = ["Very low  <35%", "Low  35–60%", "Target  60–85%", "High  85–92%", "Critical  >92%"];
const APY_LABELS  = ["Below competitor", "Near competitor", "Above competitor"];
const IDLE_LABELS = ["Low  <15%", "Medium  15–30%", "High  >30%"];

interface Props {
  marketId: string;
  recommendation: RlRecommendation | null;
  episode: RlEpisodeResponse | null;
  status: "idle" | "loading" | "success" | "error";
  error: string | null;
  onLoad: () => void;
  onReroll: () => void;
}

// ── Q-value bar chart ─────────────────────────────────────────────────────────
function QValueChart({ recommendation }: { recommendation: RlRecommendation }) {
  const data = [...recommendation.q_values].reverse(); // best at top

  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 4, right: 24, bottom: 4, left: 8 }}
      >
        <XAxis type="number" domain={[0, 1]} tickFormatter={(v) => v.toFixed(1)} tick={{ fontSize: 10 }} />
        <YAxis type="category" dataKey="label" width={110} tick={{ fontSize: 10 }} />
        <Tooltip
          formatter={(v: number) => [v.toFixed(3), "Q (normalised)"]}
          contentStyle={{ fontSize: 11 }}
        />
        <Bar dataKey="q_norm" radius={[0, 4, 4, 0]}>
          {data.map((entry) => (
            <Cell key={entry.action} fill={entry.is_best ? BLUE : SLATE} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// ── Episode trajectory chart ──────────────────────────────────────────────────
function EpisodeChart({ episode }: { episode: RlEpisodeResponse }) {
  const data = [
    {
      step: 0,
      utilization: episode.initial_state.utilization * 100,
      supply_apy: episode.initial_state.supply_apy * 100,
      action_label: "Start",
    },
    ...episode.steps.map((s) => ({
      step: s.step,
      utilization: s.utilization * 100,
      supply_apy: s.supply_apy * 100,
      action_label: s.action_label,
    })),
  ];

  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
        <XAxis dataKey="step" tick={{ fontSize: 10 }} label={{ value: "Step", position: "insideBottom", offset: -2, fontSize: 10 }} />
        <YAxis yAxisId="util" domain={[0, 105]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10 }} />
        <YAxis yAxisId="apy" orientation="right" domain={[0, "auto"]} tickFormatter={(v) => `${v.toFixed(1)}%`} tick={{ fontSize: 10 }} />
        <Tooltip
          formatter={(v: number, name: string) => [`${v.toFixed(2)}%`, name === "utilization" ? "Utilization" : "Supply APY"]}
          labelFormatter={(label, payload) => {
            const action = payload?.[0]?.payload?.action_label;
            return `Step ${label}${action ? ` — ${action}` : ""}`;
          }}
          contentStyle={{ fontSize: 11 }}
        />
        <ReferenceLine yAxisId="util" y={UTIL_KINK * 100} stroke={AMBER} strokeDasharray="4 2"
          label={{ value: "Kink 85%", fontSize: 9, fill: AMBER, position: "insideTopRight" }} />
        <ReferenceLine yAxisId="util" y={60} stroke={EMERALD} strokeDasharray="4 2"
          label={{ value: "Target floor 60%", fontSize: 9, fill: EMERALD, position: "insideBottomRight" }} />
        <Line yAxisId="util" type="monotone" dataKey="utilization" stroke={BLUE}  strokeWidth={2} dot={{ r: 3 }} name="utilization" />
        <Line yAxisId="apy"  type="monotone" dataKey="supply_apy"  stroke={SLATE} strokeWidth={1.5} dot={{ r: 2 }} strokeDasharray="4 2" name="supply_apy" />
        <Legend wrapperStyle={{ fontSize: 10 }} formatter={(v) => v === "utilization" ? "Utilization" : "Supply APY"} />
      </LineChart>
    </ResponsiveContainer>
  );
}

// ── State context pill ────────────────────────────────────────────────────────
function StatePill({ label, value, variant }: { label: string; value: string; variant?: "warn" | "ok" | "neutral" }) {
  return (
    <div className={cn(
      "rounded-md border px-2.5 py-1.5 text-xs",
      variant === "warn" ? "border-amber-200 bg-amber-50 text-amber-700" :
      variant === "ok"   ? "border-emerald-200 bg-emerald-50 text-emerald-700" :
                           "border-border bg-muted/50 text-muted-foreground"
    )}>
      <span className="font-medium">{label}</span>
      <span className="ml-1.5">{value}</span>
    </div>
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────
export function RlAdvisorPanel({ recommendation, episode, status, error, onLoad, onReroll }: Props) {
  const isIdle = status === "idle";
  const isLoading = status === "loading";
  const isReady = status === "success" && recommendation && episode;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CardTitle>RL Advisor</CardTitle>
            <Badge variant="secondary" className="text-xs gap-1">
              <Brain className="h-3 w-3" />
              Q-learning
            </Badge>
          </div>
          <div className="flex gap-2">
            {isReady && (
              <Button variant="ghost" size="sm" onClick={onReroll} className="h-7 gap-1.5 text-xs">
                <Shuffle className="h-3 w-3" />
                New episode
              </Button>
            )}
            {isIdle && (
              <Button size="sm" onClick={onLoad} className="h-7 text-xs">
                Run RL analysis
              </Button>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          A Q-learning agent trained on synthetic market dynamics recommends actions and
          simulates how the market evolves under its policy over 10 steps.
        </p>
      </CardHeader>

      <CardContent>
        {isIdle && (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-muted-foreground">
            <Brain className="h-8 w-8 opacity-20" />
            <p className="text-sm">Click "Run RL analysis" to query the trained agent.</p>
          </div>
        )}

        {isLoading && <LoadingState message="Querying RL agent…" className="py-8" />}

        {status === "error" && (
          <p className="rounded border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>
        )}

        {isReady && (
          <div className="space-y-6">

            {/* Recommended action */}
            <div className="flex items-start gap-4">
              <div className="flex-1 rounded-lg border bg-blue-50 border-blue-200 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Recommended action</p>
                <p className="mt-1 text-lg font-semibold text-blue-900">{recommendation.recommended_label}</p>
                <p className="mt-1 text-xs text-blue-700">
                  Confidence: <span className="font-mono font-semibold">{(recommendation.confidence * 100).toFixed(0)}%</span>
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <StatePill
                  label="Util bucket"
                  value={UTIL_LABELS[recommendation.state.util_bucket]}
                  variant={recommendation.state.util_bucket >= 3 ? "warn" : recommendation.state.util_bucket === 2 ? "ok" : "neutral"}
                />
                <StatePill
                  label="APY gap"
                  value={APY_LABELS[recommendation.state.apy_gap_bucket]}
                  variant={recommendation.state.apy_gap_bucket === 0 ? "warn" : recommendation.state.apy_gap_bucket === 2 ? "ok" : "neutral"}
                />
                <StatePill
                  label="Idle"
                  value={IDLE_LABELS[recommendation.state.idle_bucket]}
                  variant={recommendation.state.idle_bucket === 2 ? "warn" : "neutral"}
                />
              </div>
            </div>

            {/* Q-values chart */}
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Policy — Q-values (normalised)
              </p>
              <QValueChart recommendation={recommendation} />
              <p className="mt-1 text-xs text-muted-foreground">
                Bar height shows relative preference. Blue = recommended action.
              </p>
            </div>

            {/* Episode trajectory */}
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Episode trajectory — 10-step greedy rollout
              </p>
              <EpisodeChart episode={episode} />
              <div className="mt-2 flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                  Actions: {episode.steps.map((s) => s.action_label).join(" → ")}
                </p>
                <span className={cn(
                  "text-xs font-mono font-semibold",
                  episode.total_reward >= 8 ? "text-emerald-600" :
                  episode.total_reward >= 0 ? "text-amber-600" : "text-red-500"
                )}>
                  Total reward: {episode.total_reward.toFixed(1)}
                </span>
              </div>
            </div>

          </div>
        )}
      </CardContent>
    </Card>
  );
}
