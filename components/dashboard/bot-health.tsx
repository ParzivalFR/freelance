"use client";

import type { HealthReport } from "@/lib/bot-health";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

interface HealthState {
  report: HealthReport | null;
  error: string | null;
  loading: boolean;
  refresh: () => void;
}

const HealthContext = createContext<HealthState>({ report: null, error: null, loading: false, refresh: () => {} });

export const useBotHealth = () => useContext(HealthContext);

export function BotHealthProvider({ children }: { children: React.ReactNode }) {
  const botId = useParams()?.botId as string;
  const pathname = usePathname();
  const [report, setReport] = useState<HealthReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/bot/health?botId=${botId}`);
      const data = await res.json();
      setReport(res.ok ? data : null);
      setError(res.ok ? null : (data.error ?? "Vérification impossible"));
    } catch {
      setError("Vérification impossible");
    } finally {
      setLoading(false);
    }
  }, [botId]);

  // Revérifié à chaque changement de page : un réglage a pu être corrigé entre-temps
  useEffect(() => {
    refresh();
  }, [refresh, pathname]);

  return <HealthContext.Provider value={{ report, error, loading, refresh }}>{children}</HealthContext.Provider>;
}

/** Les problèmes du module affiché, en haut de sa page */
export function ModuleHealthNotice() {
  const { report } = useBotHealth();
  const botId = useParams()?.botId as string;
  const segment = usePathname().split("/")[4];
  const issues = report?.issues.filter((i) => i.module === segment) ?? [];
  if (!issues.length) return null;

  return (
    <div className="mx-5 mt-6 space-y-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 md:mx-7 lg:mx-8">
      {issues.map((i) => (
        <div key={i.id}>
          <p className="text-sm font-semibold text-foreground">{i.title}</p>
          <p className="text-xs text-muted-foreground">
            {i.detail} {i.fix}
          </p>
        </div>
      ))}
      <Link href={`/dashboard/bot/${botId}/health`} className="inline-block text-xs font-semibold text-brand hover:underline">
        Voir le bilan de santé
      </Link>
    </div>
  );
}

/** Bandeau de la vue d'ensemble */
export function HealthBanner() {
  const { report } = useBotHealth();
  const botId = useParams()?.botId as string;
  const issues = report?.issues ?? [];
  if (!issues.length) return null;
  const broken = issues.filter((i) => i.severity === "broken").length;
  const plural = issues.length > 1 ? "s" : "";

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">
          {issues.length} problème{plural} sur ton bot
          {broken ? `, dont ${broken} qui bloque${broken > 1 ? "nt" : ""}` : ""}
        </p>
        <p className="text-xs text-muted-foreground">
          {issues.slice(0, 2).map((i) => i.title).join(" · ")}
        </p>
      </div>
      <Link
        href={`/dashboard/bot/${botId}/health`}
        className="rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-white hover:bg-brand/90"
      >
        Voir et réparer
      </Link>
    </div>
  );
}
