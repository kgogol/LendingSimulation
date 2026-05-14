import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn, formatPct, formatDeltaPct, formatCompact } from "@/lib/utils";
import type { SimulationResult } from "@/lib/types";

interface ScenarioTableProps {
  result: SimulationResult;
}

interface Row {
  metric: string;
  before: string;
  after: string;
  delta: string;
  deltaPositive: boolean | null;
}

export function ScenarioTable({ result }: ScenarioTableProps) {
  const idleRatioBefore = result.idle_before / result.supplied_before;
  const idleRatioAfter  = result.idle_after  / result.supplied_after;

  const rows: Row[] = [
    {
      metric: "Total Supplied",
      before: formatCompact(result.supplied_before),
      after:  formatCompact(result.supplied_after),
      delta:  formatDeltaPct((result.supplied_after - result.supplied_before) / result.supplied_before),
      deltaPositive: result.supplied_after > result.supplied_before,
    },
    {
      metric: "Utilization",
      before: formatPct(result.utilization_before),
      after:  formatPct(result.utilization_after),
      delta:  formatDeltaPct(result.utilization_delta),
      deltaPositive: null,
    },
    {
      metric: "Supply APY",
      before: formatPct(result.supply_apy_before),
      after:  formatPct(result.supply_apy_after),
      delta:  formatDeltaPct(result.supply_apy_delta),
      deltaPositive: result.supply_apy_delta >= 0,
    },
    {
      metric: "Borrow APY",
      before: formatPct(result.borrow_apy_before),
      after:  formatPct(result.borrow_apy_after),
      delta:  formatDeltaPct(result.borrow_apy_delta),
      deltaPositive: result.borrow_apy_delta <= 0,
    },
    {
      metric: "Idle Liquidity",
      before: formatCompact(result.idle_before),
      after:  formatCompact(result.idle_after),
      delta:  formatDeltaPct(idleRatioAfter - idleRatioBefore),
      deltaPositive: null,
    },
    {
      metric: "Idle Ratio",
      before: formatPct(idleRatioBefore),
      after:  formatPct(idleRatioAfter),
      delta:  formatDeltaPct(idleRatioAfter - idleRatioBefore),
      deltaPositive: idleRatioAfter < idleRatioBefore,
    },
  ];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>Scenario Summary</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-xs text-muted-foreground">
                <th className="pb-2 text-left font-medium">Metric</th>
                <th className="pb-2 text-right font-medium">Before</th>
                <th className="pb-2 text-right font-medium">After</th>
                <th className="pb-2 text-right font-medium">Change</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.metric} className="border-b last:border-0">
                  <td className="py-2.5 font-medium text-foreground">{row.metric}</td>
                  <td className="py-2.5 text-right font-mono text-muted-foreground">{row.before}</td>
                  <td className="py-2.5 text-right font-mono font-semibold">{row.after}</td>
                  <td className={cn(
                    "py-2.5 text-right font-mono text-xs",
                    row.deltaPositive === null
                      ? "text-muted-foreground"
                      : row.deltaPositive
                      ? "text-emerald-600"
                      : "text-red-500"
                  )}>
                    {row.delta}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Action: <span className="font-medium capitalize">{result.action}</span>{" "}
          {result.amount.toLocaleString()} {result.loan_asset}
        </p>
      </CardContent>
    </Card>
  );
}
