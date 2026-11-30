"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import { CyberInput, CyberLabel, CyberTextarea } from "@/components/dashboard/cyber-ui";
import { useDiscordData } from "@/components/dashboard/discord-select";
import { Switch } from "@/components/ui/switch";
import type { ModuleConfig } from "@/components/dashboard/bot-types";

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex flex-wrap overflow-hidden rounded-lg border border-dashed">
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`px-3 py-1.5 font-mono text-[11px] transition ${
            value === key ? "bg-brand text-white" : "text-muted-foreground hover:bg-muted"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-2.5 rounded-xl border border-dashed bg-card p-4">
      <p className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">{title}</p>
      {children}
    </div>
  );
}

export function WelcomeModern({
  botId,
  config,
  update,
}: {
  botId: string;
  config: ModuleConfig;
  update: (key: keyof ModuleConfig, value: unknown) => void;
}) {
  const banner = config.welcomeBanner ?? "card";
  const title = config.welcomeTitle ?? "Bienvenue {username} !";
  const text = config.welcomeText ?? "Salut {mention}, tu es le membre n°{memberCount}.";
  const buttons = config.welcomeButtons ?? [];
  const setButton = (i: number, patch: Partial<{ label: string; url: string }>) =>
    update("welcomeButtons", buttons.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const bannerSource =
    banner === "card" ? config.welcomeImageBackground : banner === "image" ? config.welcomeBannerUrl : "";

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <div className="space-y-3">
        <CyberInput
          label="couleur de la barre (hex)"
          value={config.welcomeColor ?? ""}
          onChange={(v) => update("welcomeColor", v)}
          placeholder="393A41"
        />

        <Block title="1 · bannière">
          <Segmented
            value={banner}
            options={[
              ["card", "Carte avec avatar"],
              ["image", "Mon image"],
              ["none", "Aucune"],
            ]}
            onChange={(v) => update("welcomeBanner", v)}
          />
          {banner === "card" && (
            <CyberInput
              label="fond de la carte (url, png ou jpeg)"
              value={config.welcomeImageBackground ?? ""}
              onChange={(v) => update("welcomeImageBackground", v)}
              placeholder="https://gael-dev.fr/welcome-background.png"
            />
          )}
          {banner === "image" && (
            <CyberInput
              label="image (url)"
              value={config.welcomeBannerUrl ?? ""}
              onChange={(v) => update("welcomeBannerUrl", v)}
              placeholder="https://monsite.fr/banniere.png"
            />
          )}
          {/^https?:\/\/(cdn|media)\.discordapp\./i.test(bannerSource ?? "") && (
            <p className="font-mono text-[9px] leading-relaxed text-amber-400">
              ⚠ Les liens d&apos;image Discord expirent au bout de quelques heures. Hébergez
              l&apos;image ailleurs.
            </p>
          )}
        </Block>

        <Block title="2 · en-tête">
          <CyberInput label="titre" value={title} onChange={(v) => update("welcomeTitle", v)} />
          <div className="flex items-center justify-between">
            <p className="font-mono text-[10px] text-foreground">avatar du membre à droite</p>
            <Switch
              checked={config.welcomeThumbnail ?? true}
              onCheckedChange={(v) => update("welcomeThumbnail", v)}
              className="scale-75"
            />
          </div>
          <CyberTextarea
            label="texte"
            value={text}
            onChange={(v) => update("welcomeText", v)}
            rows={3}
            botId={botId}
          />
          {!`${title}${text}${config.welcomeSteps ?? ""}`.includes("{mention}") && (
            <p className="font-mono text-[9px] text-amber-400">
              ⚠ Sans {"{mention}"}, le nouveau membre ne sera pas notifié.
            </p>
          )}
        </Block>

        <Block title="3 · étapes (facultatif)">
          <CyberTextarea
            label="texte sous le séparateur"
            value={config.welcomeSteps ?? ""}
            onChange={(v) => update("welcomeSteps", v)}
            placeholder={"1. Lis le règlement\n2. Présente-toi"}
            botId={botId}
          />
        </Block>

        <Block title="4 · boutons liens (5 max)">
          {buttons.map((b, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="flex-1">
                <CyberInput label="libellé" value={b.label} onChange={(v) => setButton(i, { label: v })} />
              </div>
              <div className="flex-1">
                <CyberInput
                  label="lien"
                  value={b.url}
                  onChange={(v) => setButton(i, { url: v })}
                  placeholder="https://..."
                />
              </div>
              <button
                type="button"
                aria-label="Retirer le bouton"
                onClick={() => update("welcomeButtons", buttons.filter((_, j) => j !== i))}
                className="mb-3 text-muted-foreground hover:text-red-400"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ))}
          {buttons.some((b) => !b.label.trim() || !/^https?:\/\/\S+$/.test(b.url.trim())) && (
            <p className="font-mono text-[9px] text-amber-400">
              ⚠ Un bouton sans libellé ou sans lien https complet ne sera pas affiché.
            </p>
          )}
          {buttons.length < 5 && (
            <button
              type="button"
              onClick={() => update("welcomeButtons", [...buttons, { label: "", url: "" }])}
              className="w-full rounded-lg border border-dashed py-2 font-mono text-[11px] text-muted-foreground hover:bg-muted"
            >
              + Ajouter un bouton
            </button>
          )}
        </Block>
      </div>

      <Preview botId={botId} config={config} title={title} text={text} />
    </div>
  );
}

function Preview({
  botId,
  config,
  title,
  text,
}: {
  botId: string;
  config: ModuleConfig;
  title: string;
  text: string;
}) {
  const { data } = useDiscordData(botId);
  const banner = config.welcomeBanner ?? "card";
  const color = (config.welcomeColor ?? "").replace(/^#+/, "");
  const steps = config.welcomeSteps ?? "";
  const buttons = (config.welcomeButtons ?? []).filter((b) => b.label.trim() && b.url.trim());
  const sample: Record<string, string> = {
    mention: "@Camille",
    username: "Camille",
    tag: "camille",
    userId: "123456789012345678",
    server: "Mon Serveur",
    memberCount: "142",
    joinDate: new Date().toLocaleDateString("fr-FR"),
    joinTime: "14:32",
    accountAge: "2 ans",
    user: "Camille",
  };

  // Imitation du rendu Discord : placeholders, mentions et gras seulement.
  const render = (value: string) =>
    value
      .replace(/\{(\w+)\}/g, (m, key: string) => sample[key] ?? m)
      .split(/(<#\d+>|<@&\d+>|@Camille|\*\*[^*]+\*\*)/g)
      .map((part, i) => {
        const channel = part.match(/^<#(\d+)>$/);
        const role = part.match(/^<@&(\d+)>$/);
        let mention: string | null = null;
        if (channel) mention = `# ${data?.channels.find((c) => c.id === channel[1])?.name ?? "salon"}`;
        else if (role) mention = `@${data?.roles.find((r) => r.id === role[1])?.name ?? "rôle"}`;
        else if (part === "@Camille") mention = part;
        if (mention)
          return (
            <span key={i} className="rounded bg-[#3c4270] px-0.5 text-[#c9cdfb]">
              {mention}
            </span>
          );
        if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
        return part;
      });

  return (
    <div className="space-y-2 xl:sticky xl:top-4">
      <CyberLabel>aperçu discord (approximatif)</CyberLabel>
      <div className="rounded-xl bg-[#313338] p-4 text-[13px] leading-relaxed text-[#dbdee1]">
        <div
          className="space-y-3 rounded-lg border border-[#3f4147] bg-[#2b2d31] p-3"
          style={{ borderLeft: `4px solid #${/^[0-9a-f]{6}$/i.test(color) ? color : "393A41"}` }}
        >
          {banner === "card" && (
            <div className="flex h-40 flex-col items-center justify-center gap-1 rounded-md bg-[#1e1f22] text-white">
              <div className="size-14 rounded-full border-2 border-white bg-[#6d6f78]" />
              <p className="font-semibold">Camille</p>
              <p className="text-[11px] text-[#b5bac1]">Carte générée à l&apos;arrivée</p>
            </div>
          )}
          {banner === "image" && config.welcomeBannerUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={config.welcomeBannerUrl} alt="" className="w-full rounded-md" />
          )}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 whitespace-pre-wrap break-words">
              {title && <p className="text-lg font-bold text-white">{render(title)}</p>}
              {text && <p>{render(text)}</p>}
            </div>
            {(config.welcomeThumbnail ?? true) && <div className="size-16 shrink-0 rounded-lg bg-[#6d6f78]" />}
          </div>
          {steps.trim() && (
            <p className="whitespace-pre-wrap break-words border-t border-[#45474e] pt-3">{render(steps)}</p>
          )}
          {buttons.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {buttons.map((b, i) => (
                <span key={i} className="rounded-md bg-[#4e5058] px-3 py-1.5 text-xs font-semibold text-white">
                  {b.label} ↗
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
