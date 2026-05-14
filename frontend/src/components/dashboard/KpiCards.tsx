import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn, formatPct, formatDeltaPct, formatCompact } from "@/lib/utils";
import type { SimulationResult } from "@/lib/types";

interface KpiCardsProps {
  result: SimulationResult;
}

function DeltaChip({ delta, invert = false }: { delta: number; invert?: boolean }) {
  const isPositive = invert ? delta < 0 : delta > 0;
  const isNeutral = Math.abs(delta) < 0.0001;

  return (
    <span className={cn(
      "inline-flex items-center gap-0.5 text-xs font-medium",
      isNeutral ? "text-muted-foreground" : isPositive ? "text-emerald-600" : "text-red-500"
    )}>
      {isNeutral ? (
        <Minus className="h-3 w-3" />
      ) : isPositive ? (
        <TrendingUp className="h-3 w-3" />
      ) : (
        <TrendingDown className="h-3 w-3" />
      )}
      {formatDeltaPct(delta)}
    </span>
  );
}

export function KpiCards({ result }: KpiCardsProps) {
  const cards = [
    {
      label: "Utilization",
      before: formatPct(result.utilization_before),
      after: formatPct(result.utilization_after),
      delta: result.utilization_delta,
      invert: true,
    },
    {
      label: "Supply APY",
      before: formatPct(result.supply_apy_before),
      after: formatPct(result.supply_apy_after),
      delta: result.supply_apy_delta,
      invert: false,
    },
    {
      label: "Borrow APY",
      before: formatPct(result.borrow_apy_before),
      after: formatPct(result.borrow_apy_after),
      delta: result.borrow_apy_delta,
      invert: true,
    },
    {
      label: "Idle Liquidity",
      before: formatCompact(result.idle_before),
      after: formatCompact(result.idle_after),
      delta: result.idle_delta / result.supplied_before,
      invert: true,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map(({ label, before, after, delta, invert }) => (
        <Card key={label}>
          <CardHeader className="pb-2">
            <CardTitle>{label}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-semibold tracking-tight">{after}</p>
            <div className="mt-1 flex items-center gap-2">
              <DeltaChip delta={delta} invert={invert} />
              <span className="text-xs text-muted-foreground">was {before}</span>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
