"use client";

import { RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { MarketData, Action } from "@/lib/types";

interface SimulationControlsProps {
  markets: MarketData[];
  selectedMarketId: string | null;
  action: Action;
  amount: string;
  dataSource: string;
  isLoading: boolean;
  onMarketChange: (id: string) => void;
  onActionChange: (action: Action) => void;
  onAmountChange: (amount: string) => void;
  onSimulate: () => void;
  onRefresh: () => void;
}

export function SimulationControls({
  markets,
  selectedMarketId,
  action,
  amount,
  dataSource,
  isLoading,
  onMarketChange,
  onActionChange,
  onAmountChange,
  onSimulate,
  onRefresh,
}: SimulationControlsProps) {
  const selectedMarket = markets.find((m) => m.id === selectedMarketId);
  const parsedAmount = parseFloat(amount);
  const maxWithdraw = selectedMarket?.idle_liquidity ?? 0;
  const canSimulate = !!selectedMarketId && !!amount && !isNaN(parsedAmount) && parsedAmount > 0;

  return (
    <div className="space-y-4">
      {/* Data source */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle>Data source</CardTitle>
            <Button variant="ghost" size="sm" onClick={onRefresh} className="h-7 gap-1.5 text-xs">
              <RefreshCw className="h-3 w-3" />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Badge variant={dataSource === "live" ? "default" : "secondary"} className="text-xs">
            {dataSource === "live" ? "Live — Morpho API" : "Sample data"}
          </Badge>
          <p className="mt-2 text-xs text-muted-foreground">{markets.length} markets loaded</p>
        </CardContent>
      </Card>

      {/* Market selector */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Market</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Select value={selectedMarketId ?? ""} onValueChange={onMarketChange}>
            <SelectTrigger>
              <SelectValue placeholder="Select a market" />
            </SelectTrigger>
            <SelectContent>
              {markets.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name} <span className="text-muted-foreground">· {m.chain}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {selectedMarket && (
            <div className="grid grid-cols-2 gap-2 rounded-md bg-muted/50 p-3 text-xs">
              <div>
                <p className="text-muted-foreground">Utilization</p>
                <p className="font-mono font-semibold">{(selectedMarket.utilization * 100).toFixed(1)}%</p>
              </div>
              <div>
                <p className="text-muted-foreground">Supply APY</p>
                <p className="font-mono font-semibold">{(selectedMarket.supply_apy * 100).toFixed(2)}%</p>
              </div>
              <div>
                <p className="text-muted-foreground">Borrow APY</p>
                <p className="font-mono font-semibold">{(selectedMarket.borrow_apy * 100).toFixed(2)}%</p>
              </div>
              <div>
                <p className="text-muted-foreground">Idle</p>
                <p className="font-mono font-semibold">{(selectedMarket.idle_ratio * 100).toFixed(1)}%</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Action + amount */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Scenario</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label>Action</Label>
            <div className="flex gap-2">
              {(["deposit", "withdraw"] as Action[]).map((a) => (
                <button
                  key={a}
                  onClick={() => onActionChange(a)}
                  className={cn(
                    "flex-1 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors",
                    action === a
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-input bg-background hover:bg-accent"
                  )}
                >
                  {a.charAt(0).toUpperCase() + a.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>
              Amount ({selectedMarket?.loan_asset ?? "—"})
            </Label>
            <Input
              type="number"
              min={0}
              placeholder="e.g. 1000000"
              value={amount}
              onChange={(e) => onAmountChange(e.target.value)}
            />
            {action === "withdraw" && selectedMarket && (
              <p className="text-xs text-muted-foreground">
                Max withdrawable:{" "}
                <button
                  className="font-mono underline underline-offset-2"
                  onClick={() => onAmountChange(String(maxWithdraw))}
                >
                  {maxWithdraw.toLocaleString()}
                </button>
              </p>
            )}
          </div>

          <Button
            className="w-full"
            onClick={onSimulate}
            disabled={!canSimulate || isLoading}
          >
            {isLoading ? "Running…" : "Run Simulation"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
