"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import { CyberInput, CyberLabel, CyberTextarea } from "@/components/dashboard/cyber-ui";
import { useDiscordData } from "@/components/dashboard/discord-select";
import { Switch } from "@/components/ui/switch";
import type { ModuleConfig } from "@/components/dashboard/bot-types";

type Update = (key: keyof ModuleConfig, value: unknown) => void;

export const DEFAULT_LINE = "👋 Bienvenue {mention} ! Tu es le membre n°{memberCount}.";
const DEFAULT_TITLE = "Bienvenue {username} !";
const DEFAULT_TEXT = "Salut {mention}, tu es le membre n°{memberCount}.";
const DEFAULT_MESSAGE = "Bienvenue sur {server}, {mention} !";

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
    <div className="space-y-2.5 border-t border-dashed pt-3">
      <p className="text-xs font-semibold text-foreground">{title}</p>
      {children}
    </div>
  );
}

const isDiscordLink = (url?: string) => /^https?:\/\/(cdn|media)\.discordapp\./i.test(url ?? "");

function DiscordLinkWarning() {
  return (
    <p className="text-[11px] leading-relaxed text-amber-500">
      ⚠ Les liens d&apos;image Discord expirent au bout de quelques heures. Hébergez l&apos;image ailleurs.
    </p>
  );
}

/** Champs du message « Moderne ». */
export function WelcomeModernFields({
  botId,
  config,
  update,
}: {
  botId: string;
  config: ModuleConfig;
  update: Update;
}) {
  const banner = config.welcomeBanner ?? "card";
  const title = config.welcomeTitle ?? DEFAULT_TITLE;
  const text = config.welcomeText ?? DEFAULT_TEXT;
  const buttons = config.welcomeButtons ?? [];
  const setButton = (i: number, patch: Partial<{ label: string; url: string }>) =>
    update("welcomeButtons", buttons.map((b, j) => (j === i ? { ...b, ...patch } : b)));

  return (
    <div className="space-y-3">
      <CyberInput label="titre" value={title} onChange={(v) => update("welcomeTitle", v)} />
      <CyberTextarea
        label="texte"
        value={text}
        onChange={(v) => update("welcomeText", v)}
        rows={3}
        botId={botId}
        variables
      />
      {!config.welcomeDm && !`${title}${text}${config.welcomeSteps ?? ""}`.includes("{mention}") && (
        <p className="text-[11px] text-amber-500">⚠ Sans mention, le nouveau membre ne sera pas notifié.</p>
      )}

      <Block title="Image en haut">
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
            label="adresse de l'image"
            value={config.welcomeBannerUrl ?? ""}
            onChange={(v) => update("welcomeBannerUrl", v)}
            placeholder="https://monsite.fr/banniere.png"
          />
        )}
        {isDiscordLink(
          banner === "card" ? config.welcomeImageBackground : banner === "image" ? config.welcomeBannerUrl : ""
        ) && <DiscordLinkWarning />}
      </Block>

      <Block title="Étapes (facultatif)">
        <CyberTextarea
          label="liste sous le trait"
          value={config.welcomeSteps ?? ""}
          onChange={(v) => update("welcomeSteps", v)}
          placeholder={"1. Lis le règlement\n2. Présente-toi"}
          botId={botId}
        />
      </Block>

      <Block title="Boutons liens (5 max)">
        {buttons.map((b, i) => (
          <div key={i} className="flex items-end gap-2">
            <div className="flex-1">
              <CyberInput label="texte du bouton" value={b.label} onChange={(v) => setButton(i, { label: v })} />
            </div>
            <div className="flex-1">
              <CyberInput label="lien" value={b.url} onChange={(v) => setButton(i, { url: v })} placeholder="https://..." />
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
          <p className="text-[11px] text-amber-500">
            ⚠ Un bouton sans texte ou sans lien https complet ne sera pas affiché.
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

      <Block title="Apparence">
        <CyberInput
          label="couleur de la barre (hex)"
          value={config.welcomeColor ?? ""}
          onChange={(v) => update("welcomeColor", v)}
          placeholder="393A41"
        />
        <div className="flex items-center justify-between">
          <p className="text-xs text-foreground">Avatar du membre à droite</p>
          <Switch
            checked={config.welcomeThumbnail ?? true}
            onCheckedChange={(v) => update("welcomeThumbnail", v)}
          />
        </div>
      </Block>
    </div>
  );
}

/** Champs des styles « Texte » et « Embed classique ». */
export function WelcomeClassicFields({
  botId,
  style,
  config,
  update,
}: {
  botId: string;
  style: "text" | "embed";
  config: ModuleConfig;
  update: Update;
}) {
  return (
    <div className="space-y-3">
      {style === "text" ? (
        <CyberTextarea
          label="message"
          value={config.message ?? DEFAULT_MESSAGE}
          onChange={(v) => update("message", v)}
          rows={2}
          botId={botId}
          variables
        />
      ) : (
        <>
          <CyberInput
            label="titre"
            value={config.embedTitle ?? ""}
            onChange={(v) => update("embedTitle", v)}
            placeholder="Bienvenue sur {server} !"
          />
          <CyberTextarea
            label="texte"
            value={config.embedDescription ?? ""}
            onChange={(v) => update("embedDescription", v)}
            botId={botId}
            variables
          />
          <div className="grid grid-cols-2 gap-2">
            <CyberInput
              label="couleur (hex)"
              value={config.embedColor ?? ""}
              onChange={(v) => update("embedColor", v)}
              placeholder="5865F2"
            />
            <CyberInput label="petite ligne en bas" value={config.embedFooter ?? ""} onChange={(v) => update("embedFooter", v)} />
          </div>
          <CyberInput
            label="adresse de l'image (affichée en bas)"
            value={config.embedImage ?? ""}
            onChange={(v) => update("embedImage", v)}
            placeholder="https://..."
          />
          <div className="flex items-center justify-between">
            <p className="text-xs text-foreground">Avatar du membre à droite</p>
            <Switch checked={config.embedThumbnail ?? false} onCheckedChange={(v) => update("embedThumbnail", v)} />
          </div>
        </>
      )}

      <Block title="Carte avec avatar">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] text-muted-foreground">Envoyée dans un second message.</p>
          <Switch checked={config.useWelcomeImage ?? false} onCheckedChange={(v) => update("useWelcomeImage", v)} />
        </div>
        {config.useWelcomeImage && (
          <>
            <CyberInput
              label="fond de la carte (url, png ou jpeg)"
              value={config.welcomeImageBackground ?? ""}
              onChange={(v) => update("welcomeImageBackground", v)}
              placeholder="https://gael-dev.fr/welcome-background.png"
            />
            {isDiscordLink(config.welcomeImageBackground) && <DiscordLinkWarning />}
          </>
        )}
      </Block>
    </div>
  );
}

function Bubble({ where, children }: { where: string; children: ReactNode }) {
  return (
    <div className="space-y-2 rounded-xl bg-[#313338] p-4 text-[13px] leading-relaxed text-[#dbdee1]">
      <p className="text-[11px] font-semibold text-[#949ba4]">{where}</p>
      {children}
    </div>
  );
}

/** Imitation de ce que verra le nouveau membre : placeholders, mentions et gras seulement. */
export function WelcomePreview({ botId, config }: { botId: string; config: ModuleConfig }) {
  const { data } = useDiscordData(botId);
  const style = config.welcomeStyle ?? (config.useEmbed ? "embed" : "text");
  const dm = style === "modern" && config.welcomeDm;
  const channelName = data?.channels.find((c) => c.id === config.channelId)?.name;
  const where = channelName ? `# ${channelName}` : "Dans le salon (aucun choisi)";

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

  const bar = (hex: string | undefined) => {
    const color = (hex ?? "").replace(/^#+/, "");
    return { borderLeft: `4px solid #${/^[0-9a-f]{6}$/i.test(color) ? color : "393A41"}` };
  };
  const card = (
    <div className="flex h-40 flex-col items-center justify-center gap-1 rounded-md bg-[#1e1f22] text-white">
      <div className="size-14 rounded-full border-2 border-white bg-[#6d6f78]" />
      <p className="font-semibold">Camille</p>
      <p className="text-[11px] text-[#b5bac1]">Carte générée à l&apos;arrivée</p>
    </div>
  );
  const picture = (url: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="w-full rounded-md" />
  );

  let message: ReactNode;
  if (style === "text") {
    message = (
      <>
        <p className="whitespace-pre-wrap break-words">{render(config.message ?? DEFAULT_MESSAGE)}</p>
        {config.useWelcomeImage && card}
      </>
    );
  } else if (style === "embed") {
    message = (
      <>
        <div className="space-y-2 rounded-lg bg-[#2b2d31] p-3" style={bar(config.embedColor)}>
          {config.embedTitle && <p className="font-bold text-white">{render(config.embedTitle)}</p>}
          {config.embedDescription && (
            <p className="whitespace-pre-wrap break-words">{render(config.embedDescription)}</p>
          )}
          {config.embedImage && picture(config.embedImage)}
          {config.embedFooter && <p className="text-[11px] text-[#949ba4]">{render(config.embedFooter)}</p>}
        </div>
        {config.useWelcomeImage && card}
      </>
    );
  } else {
    const banner = config.welcomeBanner ?? "card";
    const title = config.welcomeTitle ?? DEFAULT_TITLE;
    const text = config.welcomeText ?? DEFAULT_TEXT;
    const steps = config.welcomeSteps ?? "";
    const buttons = (config.welcomeButtons ?? []).filter((b) => b.label.trim() && b.url.trim());
    message = (
      <div className="space-y-3 rounded-lg border border-[#3f4147] bg-[#2b2d31] p-3" style={bar(config.welcomeColor)}>
        {banner === "card" && card}
        {banner === "image" && config.welcomeBannerUrl && picture(config.welcomeBannerUrl)}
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
    );
  }

  const line = config.welcomeDmLine ?? DEFAULT_LINE;

  return (
    <div className="space-y-3">
      <CyberLabel>aperçu (approximatif)</CyberLabel>
      {dm ? (
        <>
          <Bubble where={where}>
            {line.trim() ? <p>{render(line)}</p> : <p className="italic text-[#949ba4]">Rien</p>}
          </Bubble>
          <Bubble where="En message privé">{message}</Bubble>
        </>
      ) : (
        <Bubble where={where}>{message}</Bubble>
      )}
    </div>
  );
}
