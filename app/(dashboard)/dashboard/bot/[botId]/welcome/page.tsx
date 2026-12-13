"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, MessageSquare, Play, Save, X } from "lucide-react";
import { toast } from "sonner";
import { CyberInput, CyberTextarea, PageHeader, LoadingScreen } from "@/components/dashboard/cyber-ui";
import { Switch } from "@/components/ui/switch";
import { useBotConfig } from "@/hooks/use-bot-config";
import { useParams } from "next/navigation";
import { ChannelSelect, RoleSelect, useDiscordData } from "@/components/dashboard/discord-select";
import {
  DEFAULT_LINE,
  Segmented,
  WelcomeClassicFields,
  WelcomeModernFields,
  WelcomePreview,
} from "@/components/dashboard/welcome-modern";
import type { ModuleConfig } from "@/components/dashboard/bot-types";

const TEMPLATES = [
  { key: "simple", name: "Discret", desc: "Une ligne dans le salon", values: { welcomeStyle: "text", useEmbed: false, welcomeDm: false } },
  { key: "full", name: "Complet", desc: "Grand message dans le salon", values: { welcomeStyle: "modern", useEmbed: false, welcomeDm: false } },
  { key: "private", name: "Discret + privé", desc: "Une ligne, le reste en privé", values: { welcomeStyle: "modern", useEmbed: false, welcomeDm: true } },
] as const;

/** Une étape du parcours : un résumé, et les réglages quand on l'ouvre. */
function Step({
  mark,
  title,
  summary,
  open,
  onOpen,
  enabled,
  onEnable,
  children,
}: {
  mark: string;
  title: string;
  summary: string;
  open: boolean;
  onOpen: () => void;
  enabled?: boolean;
  onEnable?: (v: boolean) => void;
  children: ReactNode;
}) {
  const showBody = open && enabled !== false;
  return (
    <div className="flex items-start gap-3">
      <span className="mt-3.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
        {mark}
      </span>
      <div className={`min-w-0 flex-1 rounded-xl border bg-card ${showBody ? "border-brand" : ""}`}>
        <div className="flex items-center gap-3 p-4">
          <button type="button" onClick={onOpen} aria-expanded={showBody} className="min-w-0 flex-1 text-left">
            <p className="text-sm font-semibold text-foreground">{title}</p>
            <p className="truncate text-xs text-muted-foreground">{summary}</p>
          </button>
          {onEnable ? (
            <Switch
              checked={enabled}
              aria-label={title}
              onCheckedChange={(v) => {
                onEnable(v);
                if (v && !open) onOpen();
              }}
            />
          ) : (
            <ChevronDown className={`size-4 text-muted-foreground ${open ? "rotate-180" : ""}`} />
          )}
        </div>
        {showBody && <div className="space-y-3 border-t border-dashed p-4">{children}</div>}
      </div>
    </div>
  );
}

function Section({ children }: { children: ReactNode }) {
  return <p className="pt-3 text-xs font-bold uppercase tracking-wide text-muted-foreground">{children}</p>;
}

export default function WelcomePage() {
  const params = useParams();
  const botId = params?.botId as string;
  const { config, saving, saved, updateModuleConfig, save } = useBotConfig();
  const { data: discord } = useDiscordData(botId);
  const [open, setOpen] = useState<string | null>("channel");
  const [pseudo, setPseudo] = useState("");
  const [askPseudo, setAskPseudo] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    try {
      setPseudo(localStorage.getItem("welcome-test-pseudo") ?? "");
    } catch {}
  }, []);

  if (!config) return <LoadingScreen />;

  const c: ModuleConfig = config.config;
  const style = c.welcomeStyle ?? (c.useEmbed ? "embed" : "text");
  const dm = style === "modern" && !!c.welcomeDm;
  const roles = c.autoRoleIds ?? [];
  const roleName = (id: string) => discord?.roles.find((r) => r.id === id)?.name ?? id;
  const channelName = discord?.channels.find((ch) => ch.id === c.channelId)?.name;
  const currentTemplate = dm ? "private" : style === "modern" ? "full" : style === "text" ? "simple" : null;
  const toggle = (key: string) => () => setOpen((o) => (o === key ? null : key));

  const saveConfig = async () => {
    const result = await save();
    if (result.ok) toast.success("Enregistré");
    else toast.error(result.error ?? "Erreur lors de l'enregistrement");
    return result.ok;
  };

  const sendTest = async () => {
    if (!pseudo.trim()) {
      setAskPseudo(true);
      return;
    }
    setTesting(true);
    try {
      // Le bot lit la config enregistrée : on enregistre avant de tester
      if (!(await saveConfig())) return;
      const res = await fetch("/api/bot/welcome/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ botId, pseudo }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error ?? "Test impossible");
        setAskPseudo(true);
        return;
      }
      try {
        localStorage.setItem("welcome-test-pseudo", pseudo);
      } catch {}
      setAskPseudo(false);
      toast.success(`Test demandé pour ${data.username} : regarde tes messages privés d'ici 30 secondes.`);
    } finally {
      setTesting(false);
    }
  };

  const editor = (
    <>
      {!dm && (
        <Segmented
          value={style}
          options={[
            ["modern", "Moderne"],
            ["embed", "Embed classique"],
            ["text", "Texte"],
          ]}
          onChange={(v) => {
            updateModuleConfig("welcomeStyle", v);
            updateModuleConfig("useEmbed", v === "embed");
          }}
        />
      )}
      {style === "modern" ? (
        <WelcomeModernFields botId={botId} config={c} update={updateModuleConfig} />
      ) : (
        <WelcomeClassicFields botId={botId} style={style} config={c} update={updateModuleConfig} />
      )}
    </>
  );

  return (
    <div className="space-y-5 px-5 py-6 md:px-7 lg:px-8">
      <PageHeader
        icon={<MessageSquare className="size-4" />}
        title="Welcome"
        subtitle="Ce qui se passe quand quelqu'un arrive"
        status={config.status}
      />

      <div className="flex flex-wrap items-end justify-end gap-2">
        {askPseudo && (
          <div className="w-60">
            <CyberInput label="ton pseudo discord" value={pseudo} onChange={setPseudo} placeholder="parzival" />
          </div>
        )}
        <button
          type="button"
          onClick={sendTest}
          disabled={testing || saving}
          className="flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-semibold text-foreground transition hover:bg-muted disabled:opacity-40"
        >
          <Play className="size-3.5" />
          {testing ? "Envoi..." : "M'envoyer un test"}
        </button>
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

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <div className="space-y-2.5">
          <Section>Choisis un modèle</Section>
          <div className="grid gap-2 sm:grid-cols-3">
            {TEMPLATES.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-pressed={currentTemplate === t.key}
                onClick={() => {
                  // Un modèle change la présentation, jamais les textes saisis
                  for (const [key, value] of Object.entries(t.values)) {
                    updateModuleConfig(key as keyof ModuleConfig, value);
                  }
                  setOpen(t.key === "private" ? "dm" : "channel");
                }}
                className={`rounded-xl border bg-card p-3 text-left transition hover:bg-muted ${
                  currentTemplate === t.key ? "border-brand ring-1 ring-brand" : ""
                }`}
              >
                <p className="text-sm font-semibold text-foreground">{t.name}</p>
                <p className="text-xs text-muted-foreground">{t.desc}</p>
              </button>
            ))}
          </div>

          <Section>Quand quelqu&apos;un arrive</Section>
          <Step
            mark="1"
            title="Il reçoit un rôle"
            summary={roles.length ? roles.map((id) => `@${roleName(id)}`).join(", ") : "Aucun rôle choisi"}
            open={open === "role"}
            onOpen={toggle("role")}
          >
            {config.moduleVerification && (c.verificationVerifiedRoleId || c.verificationUnverifiedRoleId) && (
              <p className="text-[11px] text-amber-500">
                La vérification est active : ces rôles sont donnés après le clic sur son bouton.
              </p>
            )}
            {roles.map((id) => (
              <div key={id} className="flex items-center gap-2">
                <span className="flex-1 text-sm text-foreground">@{roleName(id)}</span>
                <button
                  type="button"
                  aria-label="Retirer le rôle"
                  onClick={() => updateModuleConfig("autoRoleIds", roles.filter((r) => r !== id))}
                  className="text-muted-foreground hover:text-red-400"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            <RoleSelect
              botId={botId}
              value=""
              label="Ajouter un rôle"
              onChange={(v) => {
                if (v && !roles.includes(v)) updateModuleConfig("autoRoleIds", [...roles, v]);
              }}
            />
          </Step>

          <Step
            mark="2"
            title={`${dm ? "Une ligne" : "Un message"} dans ${channelName ? `# ${channelName}` : "un salon"}`}
            summary={!c.channelId ? "Choisis le salon" : dm ? (c.welcomeDmLine ?? DEFAULT_LINE) || "Rien" : "Le message de bienvenue"}
            open={open === "channel"}
            onOpen={toggle("channel")}
          >
            <ChannelSelect
              botId={botId}
              label="salon"
              value={c.channelId ?? ""}
              onChange={(v) => updateModuleConfig("channelId", v)}
              filter="text"
            />
            {dm ? (
              <CyberTextarea
                label="ligne postée dans le salon (vide = rien)"
                value={c.welcomeDmLine ?? DEFAULT_LINE}
                onChange={(v) => updateModuleConfig("welcomeDmLine", v)}
                rows={2}
                botId={botId}
                variables
              />
            ) : (
              editor
            )}
          </Step>

          <Step
            mark="3"
            title="Un message privé"
            summary={dm ? "Le grand message lui est envoyé en privé" : "Désactivé"}
            open={open === "dm"}
            onOpen={toggle("dm")}
            enabled={dm}
            onEnable={(v) => {
              updateModuleConfig("welcomeDm", v);
              // Le message privé n'existe qu'en style Moderne
              if (v) {
                updateModuleConfig("welcomeStyle", "modern");
                updateModuleConfig("useEmbed", false);
              }
            }}
          >
            <p className="text-[11px] text-muted-foreground">
              Si ses messages privés sont fermés, ce message est posté dans le salon à la place de la ligne.
            </p>
            {editor}
          </Step>

          <Section>Quand quelqu&apos;un part</Section>
          <Step
            mark="↩"
            title="Un message d'au revoir"
            summary={c.goodbyeEnabled ? "Activé" : "Désactivé"}
            open={open === "goodbye"}
            onOpen={toggle("goodbye")}
            enabled={!!c.goodbyeEnabled}
            onEnable={(v) => updateModuleConfig("goodbyeEnabled", v)}
          >
            <ChannelSelect
              botId={botId}
              label="salon"
              value={c.goodbyeChannelId ?? ""}
              onChange={(v) => updateModuleConfig("goodbyeChannelId", v)}
              filter="text"
            />
            <CyberInput
              label="message"
              value={c.goodbyeMessage ?? ""}
              onChange={(v) => updateModuleConfig("goodbyeMessage", v)}
              placeholder="**{username}** a quitté le serveur."
            />
            <div className="flex items-center justify-between">
              <p className="text-xs text-foreground">Dans un encadré rouge</p>
              <Switch
                checked={c.goodbyeUseEmbed ?? false}
                onCheckedChange={(v) => updateModuleConfig("goodbyeUseEmbed", v)}
              />
            </div>
          </Step>

          <Section>Sécurité</Section>
          <Step
            mark="!"
            title="Bloquer les comptes trop récents"
            summary={
              c.antiRaidEnabled ? `Comptes de moins de ${c.antiRaidMinAccountAgeDays ?? 7} jours` : "Désactivé"
            }
            open={open === "raid"}
            onOpen={toggle("raid")}
            enabled={!!c.antiRaidEnabled}
            onEnable={(v) => updateModuleConfig("antiRaidEnabled", v)}
          >
            <div className="grid grid-cols-2 gap-2">
              <CyberInput
                label="âge minimum du compte (jours)"
                value={String(c.antiRaidMinAccountAgeDays ?? 7)}
                onChange={(v) => updateModuleConfig("antiRaidMinAccountAgeDays", parseInt(v) || 0)}
              />
              <label className="space-y-1.5 text-xs text-muted-foreground">
                Que faire
                <select
                  value={c.antiRaidAction ?? "kick"}
                  onChange={(e) => updateModuleConfig("antiRaidAction", e.target.value)}
                  className="w-full rounded-lg border border-dashed bg-background px-2 py-2.5 text-sm text-foreground"
                >
                  <option value="kick">L&apos;expulser</option>
                  <option value="ban">Le bannir</option>
                  <option value="mute">Le rendre muet 1 h</option>
                </select>
              </label>
            </div>
            <CyberInput
              label="alerte raid : arrivées max en 10 secondes (vide = désactivé)"
              value={c.antiRaidJoinRateLimit ? String(c.antiRaidJoinRateLimit) : ""}
              onChange={(v) => updateModuleConfig("antiRaidJoinRateLimit", v ? parseInt(v) || undefined : undefined)}
              placeholder="5"
            />
            <p className="text-[11px] text-muted-foreground">
              Au-delà, le serveur passe en vérification maximale pendant 5 minutes.
            </p>
          </Step>
        </div>

        <div className="xl:sticky xl:top-4">
          <WelcomePreview botId={botId} config={c} />
        </div>
      </div>
    </div>
  );
}
