"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Save, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { LoadingScreen, PageHeader } from "@/components/dashboard/cyber-ui";
import { useDiscordData } from "@/components/dashboard/discord-select";
import { Switch } from "@/components/ui/switch";
import { useBotConfig } from "@/hooks/use-bot-config";
import { LEVELS, currentLevel, hasVerificationRoles, isPaid, levelChange, protections, type SecurityChange } from "@/lib/security-levels";
import type { BotConfig } from "@/components/dashboard/bot-types";

type Permission = "kick" | "ban" | "manageGuild" | "auditLog" | "manageMessages" | "manageRoles" | "timeout";

const PERMISSION_NAMES: Record<Permission, string> = {
  kick: "Expulser des membres",
  ban: "Bannir des membres",
  manageGuild: "Gérer le serveur",
  auditLog: "Voir les logs du serveur",
  manageMessages: "Gérer les messages",
  manageRoles: "Gérer les rôles",
  timeout: "Exclure temporairement des membres",
};

interface Row {
  title: string;
  desc: string;
  on: boolean;
  set: (v: boolean) => void;
  /** Ce qu'il faut régler avant de pouvoir allumer. */
  blocked?: string;
  /** Un plus : son absence ne rend pas la protection partielle. */
  optional?: boolean;
}

function Card({ title, state, href, rows }: { title: string; state: ReactNode; href: string; rows: Row[] }) {
  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {state}
      </div>
      {rows.map((row) => (
        <div key={row.title} className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-foreground">{row.title}</p>
            <p className="text-xs text-muted-foreground">{row.blocked ?? row.desc}</p>
          </div>
          <Switch checked={row.on} disabled={!!row.blocked} aria-label={row.title} onCheckedChange={row.set} />
        </div>
      ))}
      <Link href={href} className="inline-block text-xs text-muted-foreground underline-offset-2 hover:underline">
        Réglages détaillés
      </Link>
    </div>
  );
}

function State({ rows, problem }: { rows: Row[]; problem: boolean }) {
  const active = rows.filter((r) => r.on).length;
  const [label, color] = !active
    ? ["Non protégé", "bg-muted text-muted-foreground"]
    : problem
      ? ["Bloqué", "bg-amber-500/15 text-amber-600"]
      : rows.some((r) => !r.on && !r.optional)
        ? ["En partie", "bg-amber-500/15 text-amber-600"]
        : ["Protégé", "bg-brand/15 text-foreground"];
  return <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${color}`}>{label}</span>;
}

export default function SecurityPage() {
  const botId = useParams()?.botId as string;
  const { config, saving, saved, update, updateModuleConfig, save } = useBotConfig();
  const { data: discord } = useDiscordData(botId);
  const [permissions, setPermissions] = useState<Record<Permission, boolean> | null>(null);

  useEffect(() => {
    fetch(`/api/bot/security/health?botId=${botId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setPermissions(d?.permissions ?? null))
      .catch(() => {});
  }, [botId]);

  if (!config) return <LoadingScreen />;

  const bot: BotConfig = config;
  const c = bot.config;
  const on = protections(bot);
  const paid = isPaid(bot);
  const base = `/dashboard/bot/${botId}`;
  const level = currentLevel(bot);
  const channelName = discord?.channels.find((ch) => ch.id === c.honeypotChannelId)?.name;

  const apply = ({ config: values, flags }: SecurityChange) => {
    for (const [key, value] of Object.entries(values)) updateModuleConfig(key as keyof typeof values, value);
    for (const [key, value] of Object.entries(flags)) update(key as keyof typeof flags, value);
  };

  // Allumer un filtre ne doit pas réveiller ceux qui étaient restés cochés
  // pendant que l'automod était coupé
  const automod = (values: SecurityChange["config"]) =>
    apply({
      config: {
        ...(!(bot.moduleModeration && c.automodEnabled) && {
          automodAntiSpam: false,
          automodAntiDuplicate: false,
          automodAntiInvite: false,
          automodAntiLinks: false,
        }),
        automodEnabled: true,
        ...values,
      },
      flags: { moduleModeration: true },
    });

  const messages: Row[] = [
    {
      title: "Messages en rafale",
      desc: `${c.spamMaxMessages ?? 5} en ${c.spamWindowSeconds ?? 5} secondes`,
      on: on.spam,
      set: (v) => automod({ automodAntiSpam: v }),
    },
    { title: "Messages répétés", desc: "Le même texte encore et encore", on: on.duplicate, set: (v) => automod({ automodAntiDuplicate: v }) },
    { title: "Invitations vers d'autres serveurs", desc: "Supprimées", on: on.invites, set: (v) => automod({ automodAntiInvite: v }) },
    { title: "Tous les liens", optional: true, desc: "Supprimés, sauf les sites autorisés", on: on.links, set: (v) => automod({ automodAntiLinks: v }) },
  ];

  const bots: Row[] = [
    {
      title: "Salon piège",
      desc: channelName ? `Qui écrit dans # ${channelName} est banni` : "Qui écrit dans le salon piège est banni",
      on: on.honeypot,
      blocked: c.honeypotChannelId ? undefined : "Choisis d'abord le salon dans les réglages détaillés",
      set: (v) => update("moduleHoneypot", v),
    },
    {
      title: "Vérification au clic",
      optional: true,
      desc: "Il faut cliquer pour entrer",
      on: on.verification,
      blocked: !paid
        ? "Réservé au plan Pro"
        : hasVerificationRoles(c)
          ? undefined
          : "Choisis d'abord les rôles dans les réglages de la vérification",
      set: (v) => update("moduleVerification", v),
    },
  ];

  const antiRaid = (values: SecurityChange["config"]) =>
    apply({ config: values, flags: { moduleWelcome: true } });

  const raid: Row[] = [
    {
      title: "Refuser les comptes récents",
      desc: `Moins de ${c.antiRaidMinAccountAgeDays ?? 7} jours`,
      on: on.accounts,
      set: (v) => antiRaid({ antiRaidEnabled: v }),
    },
    {
      title: "Verrouiller si arrivées en masse",
      desc: `Plus de ${c.antiRaidJoinRateLimit ?? 10} en 10 secondes`,
      on: on.joinRate,
      set: (v) =>
        antiRaid({
          ...(v && { antiRaidEnabled: true }),
          antiRaidJoinRateLimit: v ? (c.antiRaidJoinRateLimit ?? 10) : undefined,
        }),
    },
  ];

  const nuke: Row[] = [
    {
      title: "Arrêter les suppressions en rafale",
      desc: `Salons, rôles ou bans : sanction après ${c.antinukeMaxActions ?? 3} actions`,
      on: on.antinuke,
      blocked: paid ? undefined : "Réservé au plan Pro",
      set: (v) => apply({ config: { antinukeEnabled: v }, flags: v ? { moduleAntinuke: true } : {} }),
    },
  ];

  const needs: [boolean, Permission, string][] = [
    [on.spam || on.duplicate || on.invites || on.links, "manageMessages", "le filtre des messages"],
    [(on.spam || on.duplicate || on.invites || on.links) && c.automodAction === "timeout", "timeout", "la sanction du filtre"],
    [on.accounts && (c.antiRaidAction ?? "kick") === "kick", "kick", "le refus des comptes récents"],
    [on.accounts && c.antiRaidAction === "ban", "ban", "le refus des comptes récents"],
    [on.joinRate, "manageGuild", "le verrouillage du serveur"],
    [on.honeypot, "ban", "le salon piège"],
    [on.verification, "manageRoles", "la vérification"],
    [on.antinuke, "auditLog", "l'anti-destruction"],
  ];
  const problems = permissions ? needs.filter(([active, permission]) => active && !permissions[permission]) : [];
  const blocks = (...features: string[]) => problems.some(([, , feature]) => features.includes(feature));

  const saveConfig = async () => {
    const result = await save();
    if (result.ok) toast.success("Enregistré. Le bot applique les changements en moins d'une minute.");
    else toast.error(result.error ?? "Erreur lors de l'enregistrement");
  };

  return (
    <div className="space-y-5 px-5 py-6 md:px-7 lg:px-8">
      <PageHeader
        icon={<ShieldCheck className="size-4" />}
        title="Sécurité"
        subtitle="Ce qui protège ton serveur"
        status={bot.status}
      />

      <div className="flex justify-end">
        <button
          type="button"
          onClick={saveConfig}
          disabled={saving}
          className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-40"
        >
          <Save className="size-3.5" />
          {saved ? "Enregistré" : saving ? "Enregistrement..." : "Enregistrer"}
        </button>
      </div>

      {problems.length > 0 && (
        <div className="space-y-1 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
          <p className="text-sm font-semibold text-foreground">
            {problems.length === 1 ? "Une chose bloque" : `${problems.length} choses bloquent`}
          </p>
          {problems.map(([, permission, feature]) => (
            <p key={permission + feature} className="text-xs text-muted-foreground">
              Sans la permission « {PERMISSION_NAMES[permission]} », {feature} ne fonctionne pas. Ajoute-la au rôle du bot.
            </p>
          ))}
        </div>
      )}

      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Choisis un niveau</p>
      <div className="grid gap-3 md:grid-cols-3">
        {LEVELS.map((l) => (
          <button
            key={l.key}
            type="button"
            aria-pressed={level === l.key}
            onClick={() => apply(levelChange(l.key, bot))}
            className={`flex flex-col justify-start rounded-xl border bg-card p-4 text-left transition hover:bg-muted ${
              level === l.key ? "border-brand ring-1 ring-brand" : ""
            }`}
          >
            <p className="text-base font-semibold text-foreground">{l.name}</p>
            <p className="mb-2 text-xs text-muted-foreground">{l.desc}</p>
            {l.items.map((item) => (
              <p key={item} className="text-xs text-muted-foreground">✓ {item}</p>
            ))}
          </button>
        ))}
      </div>

      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
        Ajuster{level ? "" : " (réglages sur mesure)"}
      </p>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div className="space-y-3">
          <Card
            title="« On me spamme »"
            href={`${base}/moderation`}
            rows={messages}
            state={<State rows={messages} problem={blocks("le filtre des messages", "la sanction du filtre")} />}
          />
          <Card
            title="« Des bots rejoignent »"
            href={`${base}/honeypot`}
            rows={bots}
            state={<State rows={bots} problem={blocks("le salon piège", "la vérification")} />}
          />
        </div>
        <div className="space-y-3">
          <Card
            title="« On nous attaque à plusieurs »"
            href={`${base}/welcome`}
            rows={raid}
            state={<State rows={raid} problem={blocks("le refus des comptes récents", "le verrouillage du serveur")} />}
          />
          {!bot.moduleWelcome && (
            <p className="text-xs text-muted-foreground">
              Ces protections passent par le module Welcome : l&apos;allumer réactive aussi son message d&apos;arrivée
              s&apos;il en avait un.
            </p>
          )}
          <Card
            title="« Un modérateur pète un plomb »"
            href={paid ? `${base}/antinuke` : `${base}/modules`}
            rows={nuke}
            state={<State rows={nuke} problem={blocks("l'anti-destruction")} />}
          />
          {paid && hasVerificationRoles(c) && (
            <Link href={`${base}/verification`} className="block text-xs text-muted-foreground hover:underline">
              Réglages de la vérification
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
