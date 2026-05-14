import { AlertTriangle, Info, Zap } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { Recommendation } from "@/lib/types";

const CONFIG = {
  critical: {
    Icon: Zap,
    container: "border-red-200 bg-red-50",
    icon: "text-red-500",
    label: "text-red-600",
    text: "Critical",
  },
  warning: {
    Icon: AlertTriangle,
    container: "border-amber-200 bg-amber-50",
    icon: "text-amber-500",
    label: "text-amber-600",
    text: "Warning",
  },
  info: {
    Icon: Info,
    container: "border-blue-200 bg-blue-50",
    icon: "text-blue-500",
    label: "text-blue-600",
    text: "Info",
  },
};

interface RecommendationsPanelProps {
  recommendations: Recommendation[];
}

export function RecommendationsPanel({ recommendations }: RecommendationsPanelProps) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>Recommendations</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {recommendations.length === 0 ? (
          <p className="text-sm text-muted-foreground">No recommendations — parameters look reasonable.</p>
        ) : (
          recommendations.map((rec, i) => {
            const cfg = CONFIG[rec.severity];
            const Icon = cfg.Icon;
            return (
              <div key={i} className={cn("rounded-lg border p-4", cfg.container)}>
                <div className="flex items-start gap-3">
                  <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", cfg.icon)} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={cn("text-xs font-semibold uppercase tracking-wide", cfg.label)}>
                        {cfg.text}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm font-medium text-foreground">{rec.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{rec.detail}</p>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
