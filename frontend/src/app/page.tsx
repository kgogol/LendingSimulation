"use client";

import { useSimulation } from "@/hooks/use-simulation";
import { useRl } from "@/hooks/use-rl";
import { SimulationControls } from "@/components/dashboard/SimulationControls";
import { KpiCards } from "@/components/dashboard/KpiCards";
import { MarketCharts } from "@/components/dashboard/MarketCharts";
import { ScenarioTable } from "@/components/dashboard/ScenarioTable";
import { RecommendationsPanel } from "@/components/dashboard/RecommendationsPanel";
import { RlAdvisorPanel } from "@/components/dashboard/RlAdvisorPanel";
import { PositionsPanel } from "@/components/dashboard/PositionsPanel";
import { LoadingState } from "@/components/common/LoadingState";
import { EmptyState } from "@/components/common/EmptyState";
import { Separator } from "@/components/ui/separator";

export default function Home() {
  const sim = useSimulation();
  const rl = useRl();

  const handleSimulate = () => sim.simulate();

  return (
    <div className="mx-auto max-w-screen-2xl px-6 py-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_1fr]">

        {/* ── Left: controls ── */}
        <aside>
          {sim.marketsLoading ? (
            <LoadingState message="Fetching markets…" />
          ) : sim.marketsError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {sim.marketsError}
            </div>
          ) : (
            <SimulationControls
              markets={sim.markets}
              selectedMarketId={sim.selectedMarketId}
              action={sim.action}
              amount={sim.amount}
              dataSource={sim.dataSource}
              isLoading={sim.status === "loading"}
              onMarketChange={(id) => { sim.setMarket(id); }}
              onActionChange={sim.setAction}
              onAmountChange={sim.setAmount}
              onSimulate={handleSimulate}
              onRefresh={() => sim.loadMarkets(true)}
            />
          )}
        </aside>

        {/* ── Right: results ── */}
        <section className="space-y-6">
          {sim.status === "idle" && (
            <EmptyState
              title="No simulation yet"
              description="Select a market, enter an amount, and click Run Simulation."
            />
          )}

          {sim.status === "loading" && (
            <LoadingState message="Running simulation…" />
          )}

          {sim.status === "error" && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {sim.error}
            </div>
          )}

          {sim.status === "success" && sim.result && (
            <>
              {/* Market identity */}
              <div className="flex items-center gap-3">
                <h2 className="text-xl font-semibold tracking-tight">
                  {sim.result.market.name}
                </h2>
                <span className="rounded-full border bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 border-indigo-200">
                  {sim.result.market.chain}
                </span>
                <span className="rounded-full border bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                  {sim.result.market.protocol}
                </span>
                <span className="ml-auto text-xs text-muted-foreground capitalize">
                  {sim.result.simulation.action} · {sim.result.simulation.amount.toLocaleString()} {sim.result.simulation.loan_asset}
                </span>
              </div>

              <Separator />

              {/* KPI row */}
              <KpiCards result={sim.result.simulation} />

              {/* Largest positions */}
              <PositionsPanel marketId={sim.result.market.id} />

              {/* Charts */}
              <MarketCharts result={sim.result.simulation} market={sim.result.market} />

              {/* Table + Recommendations */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <ScenarioTable result={sim.result.simulation} />
                <RecommendationsPanel recommendations={sim.result.recommendations} />
              </div>

              <Separator />

              {/* ── RL Advisor ── */}
              <RlAdvisorPanel
                marketId={sim.result.market.id}
                recommendation={rl.recommendation}
                episode={rl.episode}
                status={rl.status}
                error={rl.error}
                onLoad={() => sim.selectedMarketId && rl.load(sim.selectedMarketId)}
                onReroll={() => sim.selectedMarketId && rl.reroll(sim.selectedMarketId)}
              />

              <p className="text-xs text-muted-foreground">
                Rates computed using a simplified kinked interest rate model.
                RL policy trained with Q-learning on synthetic market dynamics (8 000 episodes).
                Both are scenario-analysis tools, not production risk engines.
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
