"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import { FaDiscord } from "react-icons/fa";
import { Terminal } from "lucide-react";
import { StatCard, PageHeader, LoadingScreen } from "@/components/dashboard/cyber-ui";
import type { BotConfig } from "@/components/dashboard/bot-types";
import { HealthBanner } from "@/components/dashboard/bot-health";
import { OrphanCommandsBanner } from "@/components/dashboard/orphan-commands-banner";
import { useBotSocket } from "@/hooks/use-bot-socket";
import { useToast } from "@/components/ui/use-toast";
import { Power, Square, RotateCw } from "lucide-react";

export default function BotOverviewPage() {
  const params = useParams();
  const botId = params?.botId as string;

  const { toast } = useToast();
  const [config, setConfig] = useState<BotConfig | null>(null);
  const [workerLoading, setWorkerLoading] = useState<"START" | "STOP" | "RESTART" | null>(null);
  const [logs, setLogs] = useState<string[]>([
    "> SYSTEM_BOOT..................OK",
    "> LOADING_ENGINE..............OK",
    "> AWAITING_CONFIG.............READY",
  ]);

  const addLog = (msg: string) =>
    setLogs((prev) => [...prev.slice(-6), `> ${msg}`]);

  const sendWorkerCommand = async (cmd: "START" | "STOP" | "RESTART") => {
    if (!config) return;
    setWorkerLoading(cmd);
    try {
      const res = await fetch("/api/bot/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: config.id, workerCommand: cmd }),
      });
      if (!res.ok) {
        toast({ title: "Erreur", description: "Impossible d'envoyer la commande.", variant: "destructive" });
        return;
      }
      addLog(`WORKER_CMD: ${cmd}...`);
    } finally {
      setWorkerLoading(null);
    }
  };

  // Temps réel via socket
  const { connected } = useBotSocket({
    botId,
    onStatus: ({ status }) => {
      setConfig((prev) => prev ? { ...prev, status } : prev);
      addLog(`BOT_STATUS: ${status}`);
    },
    onLog: ({ message }) => addLog(message),
    onLevelUp: ({ username, level }) => addLog(`LEVEL_UP: ${username} → lvl ${level}`),
    onModeration: ({ type, targetId }) => addLog(`MODERATION: ${type} → ${targetId}`),
  });

  useEffect(() => {
    if (!botId) return;

    fetch(`/api/bot/config?botId=${botId}`)
      .then((r) => r.json())
      .then((data) => {
        setConfig({ ...data, config: data.config ?? {} });
        addLog(`BOT_LOADED: ${data.name}`);
      });

    const searchParams = new URLSearchParams(window.location.search);
    if (searchParams.get("success")) {
      const plan = searchParams.get("plan");
      addLog(`PAYMENT_SUCCESS: ${plan}.....OK`);
      window.history.replaceState({}, "", `/dashboard/bot/${botId}`);
    }
    if (searchParams.get("cancelled")) {
      addLog("PAYMENT_CANCELLED.........");
      window.history.replaceState({}, "", `/dashboard/bot/${botId}`);
    }
  }, [botId]);

  if (!config) return <LoadingScreen />;

  const activeModules = [
    config.moduleWelcome,
    config.moduleModeration,
    config.moduleTickets,
    config.moduleLevel,
  ].filter(Boolean).length;

  return (
    <div className="space-y-6 px-5 py-6 md:px-7 lg:px-8">
      <PageHeader
        icon={<FaDiscord className="size-4" />}
        title="Vue d'ensemble"
        subtitle="Moteur propriétaire — v1.0.0"
        status={config.status}
      />

      <HealthBanner />

      <OrphanCommandsBanner botId={botId} />

      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          label="bot_status"
          value={config.status}
          sub={
            config.status === "ONLINE"
              ? "Connecté et opérationnel"
              : "Inactif — déploiement requis"
          }
          accent={config.status === "ONLINE"}
          pulse
        />
        <StatCard
          label="modules_actifs"
          value={`${activeModules} / 4`}
          sub={`${4 - activeModules} module(s) disponible(s)`}
          accent={activeModules > 0}
        />
        <StatCard
          label="token"
          value={config.hasToken ? "CONFIGURÉ" : "MANQUANT"}
          sub={
            config.hasToken
              ? "Chiffré — connexion sécurisée"
              : "Token requis pour déployer"
          }
          accent={config.hasToken}
        />
      </div>

      {/* Plan badge */}
      <div className="flex items-center gap-3 rounded-xl border border-dashed bg-card px-4 py-3">
        <div className="flex-1">
          <p className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">plan_actif</p>
          <p className="mt-1 font-mono text-sm font-bold text-foreground">
            {config.plan === "ZIP" || config.plan === "RAR"
              ? "Livraison .zip"
              : config.plan === "PRO" || config.plan === "MANAGED"
                ? "Pro — Hébergé 24/7"
                : "Plan Free"}
          </p>
        </div>
        <div
          className={`rounded-full px-2.5 py-1 font-mono text-[9px] uppercase tracking-widest ${
            config.plan
              ? "border border-green-500/30 bg-green-500/10 text-green-500"
              : "border border-dashed text-muted-foreground/40"
          }`}
        >
          {config.plan ?? "FREE"}
        </div>
      </div>

      {/* Contrôles */}
      <div className="flex gap-2">
        {config.status === "OFFLINE" || config.status === "ERROR" ? (
          <button
            onClick={() => sendWorkerCommand("START")}
            disabled={!!workerLoading}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-green-600/20 px-3 py-2.5 font-mono text-[11px] font-bold text-green-400 transition hover:bg-green-600/30 disabled:opacity-50"
          >
            <Power className="size-3.5" />
            {workerLoading === "START" ? "démarrage..." : "Démarrer"}
          </button>
        ) : (
          <button
            onClick={() => sendWorkerCommand("STOP")}
            disabled={!!workerLoading}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600/20 px-3 py-2.5 font-mono text-[11px] font-bold text-red-400 transition hover:bg-red-600/30 disabled:opacity-50"
          >
            <Square className="size-3.5" />
            {workerLoading === "STOP" ? "arrêt..." : "Arrêter"}
          </button>
        )}
        <button
          onClick={() => sendWorkerCommand("RESTART")}
          disabled={!!workerLoading}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600/20 px-3 py-2.5 font-mono text-[11px] font-bold text-blue-400 transition hover:bg-blue-600/30 disabled:opacity-50"
        >
          <RotateCw className={`size-3.5 ${workerLoading === "RESTART" ? "animate-spin" : ""}`} />
          {workerLoading === "RESTART" ? "redémarrage..." : "Redémarrer"}
        </button>
      </div>

      {/* Terminal logs */}
      <div className="rounded-xl border border-dashed bg-card">
        <div className="flex items-center gap-2 border-b border-dashed px-4 py-3">
          <Terminal className="size-3.5 text-muted-foreground/50" />
          <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            system_log
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            <div className={`size-1.5 rounded-full ${connected ? "animate-pulse bg-green-500" : "bg-muted-foreground/30"}`} />
            <span className="font-mono text-[9px] uppercase text-muted-foreground/50">{connected ? "live" : "polling"}</span>
          </div>
        </div>
        <div className="p-4">
          <div className="space-y-1">
            {logs.map((log, i) => (
              <motion.p
                key={`${log}-${i}`}
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                className={`font-mono text-[11px] ${
                  i === logs.length - 1
                    ? "text-blue-500"
                    : "text-muted-foreground/40"
                }`}
              >
                {log}
              </motion.p>
            ))}
          </div>
        </div>
      </div>

      <p className="pb-2 text-center font-mono text-[9px] uppercase tracking-widest text-muted-foreground/30">
        bot-engine v1.0.0 — moteur propriétaire — connexion chiffrée
      </p>
    </div>
  );
}
