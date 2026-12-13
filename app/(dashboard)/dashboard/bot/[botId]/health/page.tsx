"use client";

import { useBotHealth } from "@/components/dashboard/bot-health";
import { LoadingScreen, PageHeader } from "@/components/dashboard/cyber-ui";
import { HeartPulse, RotateCw } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";

export default function HealthPage() {
  const botId = useParams()?.botId as string;
  const { report, error, loading, refresh } = useBotHealth();

  if (loading && !report) return <LoadingScreen />;

  const issues = report?.issues ?? [];
  const broken = issues.filter((i) => i.severity === "broken").length;
  const counts = [
    { value: broken, label: "choses ne marchent pas", color: "text-red-500" },
    { value: issues.length - broken, label: "marchent à moitié", color: "text-amber-500" },
    { value: report?.healthy.length ?? 0, label: "modules en bon état", color: "text-brand" },
  ];

  return (
    <div className="space-y-5 px-5 py-6 md:px-7 lg:px-8">
      <PageHeader
        icon={<HeartPulse className="size-4" />}
        title="Bilan de santé"
        subtitle="Ce qui empêche tes modules de fonctionner, et comment le réparer"
      />

      <button
        onClick={refresh}
        disabled={loading}
        className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs font-semibold hover:bg-accent disabled:opacity-50"
      >
        <RotateCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
        Revérifier
      </button>

      {error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm">
          {error}. Vérifie le token et le serveur dans « Identité &amp; Token », et que le bot est bien présent sur ton serveur.
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {counts.map((s) => (
              <div key={s.label} className="rounded-xl border bg-card px-4 py-3">
                <p className={`font-(family-name:--font-bricolage) text-4xl font-extrabold ${s.color}`}>{s.value}</p>
                <p className="text-xs text-muted-foreground">{s.label}</p>
              </div>
            ))}
          </div>

          {issues.length > 0 && (
            <div className="space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                À réparer, le plus grave d&apos;abord
              </p>
              {issues.map((i) => (
                <div key={i.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      i.severity === "broken" ? "bg-red-500/15 text-red-500" : "bg-amber-500/15 text-amber-500"
                    }`}
                  >
                    {i.severity === "broken" ? "Ne marche pas" : "À moitié"}
                  </span>
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="text-sm font-semibold">{i.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {i.moduleLabel} · {i.detail} {i.fix}
                    </p>
                  </div>
                  <Link
                    href={`/dashboard/bot/${botId}/${i.module}`}
                    className="rounded-lg border px-3 py-2 text-xs font-semibold hover:bg-accent"
                  >
                    Ouvrir le réglage
                  </Link>
                </div>
              ))}
            </div>
          )}

          {report && report.healthy.length > 0 && (
            <div className="space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">En bon état</p>
              <p className="rounded-xl border bg-card px-4 py-3 text-xs text-muted-foreground">
                {report.healthy.join(" · ")}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
