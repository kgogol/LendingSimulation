"use client";

import { useEffect, useState, useCallback } from "react";
import { Users, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/common/LoadingState";
import { fetchPositions } from "@/lib/api";
import type { PositionsResponse, Position } from "@/lib/types";

// ── helpers ───────────────────────────────────────────────────────────────────

function truncateAddress(addr: string): string {
  if (!addr || addr.length < 10) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function etherscanUrl(addr: string): string {
  return `https://etherscan.io/address/${addr}`;
}

function fmtUsd(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000)     return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

function fmtPct(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}

// ── sub-components ────────────────────────────────────────────────────────────

interface RowProps {
  rank: number;
  position: Position;
  poolTotal: number;  // total supply or total borrow (for % calc)
  mode: "supply" | "borrow";
}

function PositionRow({ rank, position, poolTotal, mode }: RowProps) {
  const usd   = mode === "supply" ? position.supply_usd : position.borrow_usd;
  const share = poolTotal > 0 ? usd / poolTotal : 0;

  return (
    <tr className="border-b border-border/50 last:border-0 hover:bg-muted/30 transition-colors">
      <td className="py-2 pl-3 pr-2 text-xs text-muted-foreground w-6">{rank}</td>
      <td className="py-2 pr-3">
        <a
          href={etherscanUrl(position.address)}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-xs text-blue-600 hover:text-blue-800 hover:underline"
        >
          {truncateAddress(position.address)}
        </a>
      </td>
      <td className="py-2 pr-3 text-right text-xs font-medium tabular-nums">
        {fmtUsd(usd)}
      </td>
      <td className="py-2 pr-3 text-right text-xs text-muted-foreground tabular-nums">
        {fmtPct(share)}
      </td>
      {mode === "borrow" && (
        <td className="py-2 pr-3 text-right text-xs text-muted-foreground tabular-nums">
          {fmtUsd(position.collateral_usd)}
        </td>
      )}
    </tr>
  );
}

interface TableProps {
  title: string;
  positions: Position[];
  poolTotal: number;
  mode: "supply" | "borrow";
  emptyMessage: string;
}

function PositionTable({ title, positions, poolTotal, mode, emptyMessage }: TableProps) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      {positions.length === 0 ? (
        <p className="text-xs text-muted-foreground italic py-4 text-center">{emptyMessage}</p>
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full">
            <thead>
              <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                <th className="py-1.5 pl-3 pr-2 text-left font-medium w-6">#</th>
                <th className="py-1.5 pr-3 text-left font-medium">Address</th>
                <th className="py-1.5 pr-3 text-right font-medium">
                  {mode === "supply" ? "Supplied" : "Borrowed"}
                </th>
                <th className="py-1.5 pr-3 text-right font-medium">Share</th>
                {mode === "borrow" && (
                  <th className="py-1.5 pr-3 text-right font-medium">Collateral</th>
                )}
              </tr>
            </thead>
            <tbody>
              {positions.map((p, i) => (
                <PositionRow
                  key={p.address}
                  rank={i + 1}
                  position={p}
                  poolTotal={poolTotal}
                  mode={mode}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── main panel ────────────────────────────────────────────────────────────────

interface Props {
  marketId: string;
}

type PanelStatus = "idle" | "loading" | "success" | "error";

export function PositionsPanel({ marketId }: Props) {
  const [data, setData]       = useState<PositionsResponse | null>(null);
  const [status, setStatus]   = useState<PanelStatus>("idle");
  const [error, setError]     = useState<string | null>(null);
  const [lastId, setLastId]   = useState<string | null>(null);

  const load = useCallback(async (id: string) => {
    setStatus("loading");
    setError(null);
    try {
      const result = await fetchPositions(id);
      setData(result);
      setLastId(id);
      setStatus("success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load positions");
      setStatus("error");
    }
  }, []);

  // Auto-load when marketId changes
  useEffect(() => {
    if (marketId && marketId !== lastId) {
      load(marketId);
    }
  }, [marketId, lastId, load]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-muted-foreground" />
              Largest Positions
            </CardTitle>
            {status === "success" && data && (
              <Badge variant="outline" className="text-xs">
                {data.source === "live" ? "Live" : "Unavailable"}
              </Badge>
            )}
          </div>
          {(status === "success" || status === "error") && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => load(marketId)}
              className="h-7 gap-1.5 text-xs"
            >
              <RefreshCw className="h-3 w-3" />
              Refresh
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Top 5 suppliers and borrowers in this market, sourced live from Morpho Blue.
        </p>
      </CardHeader>

      <CardContent>
        {status === "loading" && (
          <LoadingState message="Fetching on-chain positions…" className="py-8" />
        )}

        {status === "error" && (
          <p className="rounded border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {error}
          </p>
        )}

        {status === "success" && data && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <PositionTable
              title="Top Suppliers"
              positions={data.top_suppliers}
              poolTotal={data.total_supplied}
              mode="supply"
              emptyMessage="No supplier positions found."
            />
            <PositionTable
              title="Top Borrowers"
              positions={data.top_borrowers}
              poolTotal={data.total_borrowed}
              mode="borrow"
              emptyMessage="No borrower positions found."
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
