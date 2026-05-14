"use client";

import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ReferenceLine,
  PieChart, Pie, Cell, Legend, ResponsiveContainer,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SimulationResult, MarketData } from "@/lib/types";

const SLATE = "#94a3b8";
const BLUE  = "#3b82f6";
const MUTED = "#e2e8f0";

interface MarketChartsProps {
  result: SimulationResult;
  market: MarketData;
}

export function MarketCharts({ result, market }: MarketChartsProps) {
  const utilData = [
    { label: "Before", value: +(result.utilization_before * 100).toFixed(2) },
    { label: "After",  value: +(result.utilization_after  * 100).toFixed(2) },
  ];

  const apyData = [
    {
      metric: "Supply APY",
      before: +(result.supply_apy_before * 100).toFixed(3),
      after:  +(result.supply_apy_after  * 100).toFixed(3),
    },
    {
      metric: "Borrow APY",
      before: +(result.borrow_apy_before * 100).toFixed(3),
      after:  +(result.borrow_apy_after  * 100).toFixed(3),
    },
  ];

  const pieBefore = [
    { name: "Borrowed", value: +(market.total_borrowed / market.total_supplied * 100).toFixed(1) },
    { name: "Idle",     value: +(market.idle_ratio * 100).toFixed(1) },
  ];
  const pieAfter = [
    { name: "Borrowed", value: +(market.total_borrowed / result.supplied_after * 100).toFixed(1) },
    { name: "Idle",     value: +((result.idle_after / result.supplied_after) * 100).toFixed(1) },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {/* Utilization */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Utilization</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={utilData} margin={{ top: 16, right: 8, bottom: 0, left: -16 }}>
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => [`${v}%`, "Utilization"]} />
              <ReferenceLine y={85} stroke="#f59e0b" strokeDasharray="4 2" label={{ value: "Kink", fontSize: 10, fill: "#f59e0b" }} />
              <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                <Cell fill={SLATE} />
                <Cell fill={BLUE} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* APY before/after */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>APY Before / After</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={apyData} margin={{ top: 16, right: 8, bottom: 0, left: -16 }}>
              <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => [`${v}%`]} />
              {market.competitor_supply_apy > 0 && (
                <ReferenceLine
                  y={+(market.competitor_supply_apy * 100).toFixed(3)}
                  stroke="#10b981"
                  strokeDasharray="4 2"
                  label={{ value: "Benchmark", fontSize: 10, fill: "#10b981" }}
                />
              )}
              <Bar dataKey="before" name="Before" fill={SLATE} radius={[4, 4, 0, 0]} />
              <Bar dataKey="after"  name="After"  fill={BLUE}  radius={[4, 4, 0, 0]} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Liquidity composition */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Liquidity Composition</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-around">
            <div className="text-center">
              <p className="mb-1 text-xs text-muted-foreground">Before</p>
              <PieChart width={120} height={120}>
                <Pie data={pieBefore} cx={55} cy={55} innerRadius={32} outerRadius={52} dataKey="value" paddingAngle={2}>
                  <Cell fill={BLUE} />
                  <Cell fill={MUTED} />
                </Pie>
                <Tooltip formatter={(v: number) => [`${v}%`]} />
              </PieChart>
            </div>
            <div className="text-center">
              <p className="mb-1 text-xs text-muted-foreground">After</p>
              <PieChart width={120} height={120}>
                <Pie data={pieAfter} cx={55} cy={55} innerRadius={32} outerRadius={52} dataKey="value" paddingAngle={2}>
                  <Cell fill={BLUE} />
                  <Cell fill={MUTED} />
                </Pie>
                <Tooltip formatter={(v: number) => [`${v}%`]} />
              </PieChart>
            </div>
          </div>
          <div className="mt-2 flex items-center justify-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: BLUE }} />Borrowed</span>
            <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: MUTED }} />Idle</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
