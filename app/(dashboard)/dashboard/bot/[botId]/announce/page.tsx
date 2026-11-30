"use client";

import { useState } from "react";
import { Megaphone, Send } from "lucide-react";
import { CyberInput, CyberTextarea, PageHeader, LoadingScreen } from "@/components/dashboard/cyber-ui";
import { Switch } from "@/components/ui/switch";
import { useBotConfig } from "@/hooks/use-bot-config";
import { useParams } from "next/navigation";
import { ChannelSelect } from "@/components/dashboard/discord-select";
import { AnnounceModernPreview } from "@/components/dashboard/announce-modern-preview";
import { toast } from "sonner";

const DEFAULT_COLOR = "393a41";

export default function AnnouncePage() {
  const params = useParams();
  const botId = params?.botId as string;
  const { config, update, save: saveCommandToggle, saving: savingToggle } = useBotConfig();

  // "copy" : reprend une annonce existante et l'envoie comme nouveau message ailleurs.
  const [action, setAction] = useState<"new" | "edit" | "copy">("new");
  const [channelId, setChannelId] = useState("");
  const [messageLink, setMessageLink] = useState("");
  const [messageId, setMessageId] = useState("");
  const [mode, setMode] = useState<"text" | "embed" | "modern">("text");
  // Un message Moderne déjà envoyé ne peut pas redevenir classique
  const [loadedModern, setLoadedModern] = useState(false);
  const [content, setContent] = useState("");
  const [embedTitle, setEmbedTitle] = useState("");
  const [embedDescription, setEmbedDescription] = useState("");
  const [embedColor, setEmbedColor] = useState(DEFAULT_COLOR);
  const [embedFooter, setEmbedFooter] = useState("");
  const [embedImageUrl, setEmbedImageUrl] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!config) return <LoadingScreen />;

  const hasContent =
    mode === "text"
      ? !!content.trim()
      : !!(embedTitle.trim() || embedDescription.trim() || (mode === "modern" && embedImageUrl.trim()));
  const modernLocked = action === "edit" && loadedModern;
  const canSend = action === "edit" ? !!messageId && hasContent : !!channelId && hasContent;

  // Parse un lien de message Discord → { channelId, messageId }
  const parseMessageLink = (link: string): { channelId: string; messageId: string } | null => {
    const m = link.trim().match(/channels\/\d+\/(\d+)\/(\d+)/);
    return m ? { channelId: m[1], messageId: m[2] } : null;
  };

  const loadMessage = async () => {
    const parsed = parseMessageLink(messageLink);
    if (!parsed) {
      toast.error("Lien de message Discord invalide. Fais clic droit sur le message → Copier le lien du message.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/bot/${botId}/announce?channelId=${parsed.channelId}&messageId=${parsed.messageId}`);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Impossible de charger le message");
        return;
      }
      // En duplication, le salon d'origine n'est pas la destination : on
      // laisse l'utilisateur choisir où envoyer la copie.
      if (action === "edit") setChannelId(parsed.channelId);
      setMessageId(parsed.messageId);
      setLoadedModern(data.mode === "modern");
      if (data.mode === "embed" || data.mode === "modern") {
        setMode(data.mode);
        setContent(data.content ?? "");
        setEmbedTitle(data.embed.title ?? "");
        setEmbedDescription(data.embed.description ?? "");
        setEmbedColor(data.embed.color ?? DEFAULT_COLOR);
        setEmbedFooter(data.embed.footer ?? "");
        setEmbedImageUrl(data.embed.imageUrl ?? "");
      } else {
        setMode("text");
        setContent(data.content ?? "");
      }
      toast.success(
        action === "copy"
          ? "Annonce chargée ! Choisis le salon de destination puis envoie."
          : "Annonce chargée ! Modifie puis enregistre."
      );
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setContent("");
    setEmbedTitle("");
    setEmbedDescription("");
    setEmbedColor(DEFAULT_COLOR);
    setEmbedFooter("");
    setEmbedImageUrl("");
  };

  const submit = async () => {
    if (!canSend || sending) return;
    setSending(true);
    try {
      const embedPayload =
        mode !== "text"
          ? { title: embedTitle, description: embedDescription, color: embedColor || DEFAULT_COLOR, footer: embedFooter, imageUrl: embedImageUrl }
          : undefined;

      const res = await fetch(`/api/bot/${botId}/announce`, {
        method: action === "edit" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId,
          ...(action === "edit" && { messageId }),
          mode,
          content,
          embed: embedPayload,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Une erreur est survenue");
        return;
      }
      if (action === "new") {
        toast.success("Message envoyé avec succès !");
        resetForm();
      } else if (action === "copy") {
        // Formulaire conservé : on peut enchaîner l'envoi vers d'autres salons.
        toast.success("Copie envoyée ! Choisis un autre salon pour la renvoyer.");
      } else {
        toast.success("Annonce modifiée avec succès !");
      }
    } finally {
      setSending(false);
    }
  };

  const colorHex = (embedColor || DEFAULT_COLOR).replace("#", "");
  const previewColor = `#${colorHex}`;

  return (
    <div className="space-y-6 px-5 py-6 md:px-7 lg:px-8">
      <PageHeader
        icon={<Megaphone className="size-4" />}
        title="Annonces"
        subtitle="Envoie un message ou un embed dans n'importe quel salon via ton bot"
        status={config.status}
      />

      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-xl border border-dashed bg-card p-4">
          <div>
            <p className="font-mono text-[10px] text-foreground">commande_slash_/annonce</p>
            <p className="font-mono text-[9px] text-muted-foreground/60">
              Permet au staff (rôle Gérer le serveur) de poster une annonce directement depuis Discord
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              checked={config.moduleAnnounceCommand}
              onCheckedChange={(v) => update("moduleAnnounceCommand", v)}
              className="scale-75"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await saveCommandToggle();
                if (!res.ok) toast.error(res.error ?? "Erreur lors de l'enregistrement");
                else toast.success("Enregistré");
              }}
              disabled={savingToggle}
              className="rounded-lg border border-dashed px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-40"
            >
              {savingToggle ? "..." : "save"}
            </button>
          </div>
        </div>

        {/* Action */}
        <div className="rounded-xl border border-dashed bg-card p-4 space-y-3">
          <p className="font-mono text-[9px] uppercase tracking-widest text-blue-500/70">— action —</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {([["new", "✚ Nouvelle annonce"], ["edit", "✎ Modifier une annonce"], ["copy", "⧉ Dupliquer une annonce"]] as const).map(([a, label]) => (
              <button
                key={a}
                type="button"
                onClick={() => {
                  // Repartir d'un salon et d'un message vierges évite d'envoyer
                  // par erreur la copie dans le salon d'origine.
                  setAction(a);
                  setChannelId("");
                  setMessageId("");
                  setMessageLink("");
                  setLoadedModern(false);
                }}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 font-mono text-[10px] uppercase tracking-widest transition ${
                  action === a
                    ? "border-blue-500/40 bg-blue-500/10 text-blue-400"
                    : "border-dashed text-muted-foreground/50 hover:border-blue-500/20 hover:text-muted-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Annonce existante à charger (modification ou duplication) */}
        {action !== "new" && (
          <div className="rounded-xl border border-dashed bg-card p-4 space-y-3">
            <p className="font-mono text-[9px] uppercase tracking-widest text-blue-500/70">
              {action === "edit" ? "— annonce à modifier —" : "— annonce à dupliquer —"}
            </p>
            <div className="space-y-1.5">
              <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-muted-foreground">lien_du_message</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={messageLink}
                  onChange={(e) => setMessageLink(e.target.value)}
                  placeholder="https://discord.com/channels/…/…/…"
                  className="w-full rounded-lg border border-dashed bg-background py-2.5 pl-3 pr-3 font-mono text-sm text-foreground placeholder-muted-foreground/40 outline-hidden transition focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/10"
                />
                <button
                  type="button"
                  onClick={loadMessage}
                  disabled={loading || !messageLink.trim()}
                  className="shrink-0 rounded-lg border border-dashed px-4 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground transition hover:border-blue-500/30 hover:text-blue-400 disabled:opacity-40"
                >
                  {loading ? "…" : "charger"}
                </button>
              </div>
              <p className="font-mono text-[9px] text-muted-foreground/50">
                Clic droit sur le message → <span className="text-foreground">Copier le lien du message</span>.{" "}
                {action === "edit"
                  ? "Le bot ne peut modifier que ses propres messages."
                  : "N'importe quel message que le bot peut lire, même s'il ne l'a pas envoyé. Tu peux ajuster le contenu avant l'envoi."}
              </p>
              {messageId && (
                <p className="font-mono text-[9px] text-green-500/70">✓ Message chargé (ID {messageId})</p>
              )}
            </div>
          </div>
        )}

        {/* Salon de destination (nouvelle annonce ou copie) */}
        {action !== "edit" && (
          <div className="rounded-xl border border-dashed bg-card p-4 space-y-3">
            <p className="font-mono text-[9px] uppercase tracking-widest text-blue-500/70">
              {action === "copy" ? "— salon de destination —" : "— salon cible —"}
            </p>
            <ChannelSelect
              botId={botId}
              label="channel_id"
              value={channelId}
              onChange={setChannelId}
              filter="text"
            />
          </div>
        )}

        {/* Mode */}
        <div className="rounded-xl border border-dashed bg-card p-4 space-y-3">
          <p className="font-mono text-[9px] uppercase tracking-widest text-blue-500/70">— type de message —</p>
          <div className="grid grid-cols-3 gap-2">
            {(["text", "embed", "modern"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                disabled={modernLocked && m !== "modern"}
                className={`disabled:cursor-not-allowed disabled:opacity-30 flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 font-mono text-[10px] uppercase tracking-widest transition ${
                  mode === m
                    ? "border-blue-500/40 bg-blue-500/10 text-blue-400"
                    : "border-dashed text-muted-foreground/50 hover:border-blue-500/20 hover:text-muted-foreground"
                }`}
              >
                {m === "text" ? "✉ Texte simple" : m === "embed" ? "▦ Embed" : "✦ Moderne"}
              </button>
            ))}
          </div>
        </div>

        {/* Contenu */}
        {mode === "text" ? (
          <div className="rounded-xl border border-dashed bg-card p-4 space-y-3">
            <p className="font-mono text-[9px] uppercase tracking-widest text-blue-500/70">— message —</p>
            <CyberTextarea
              label="contenu"
              value={content}
              onChange={setContent}
              placeholder="Salut tout le monde ! Voici une annonce importante…"
              botId={botId}
            />
          </div>
        ) : (
          <div className="rounded-xl border border-dashed bg-card p-4 space-y-3">
            <p className="font-mono text-[9px] uppercase tracking-widest text-blue-500/70">
              {mode === "modern" ? "— moderne —" : "— embed —"}
            </p>
            {mode === "modern" && (
              <>
                <CyberInput
                  label="image en haut (url, optionnel)"
                  value={embedImageUrl}
                  onChange={setEmbedImageUrl}
                  placeholder="https://..."
                />
                <p className="font-mono text-[9px] text-muted-foreground/60">
                  Une ligne contenant seulement --- trace un trait entre deux sections. ### devant une
                  ligne en fait un sous-titre. Une mention de rôle ou @everyone dans le texte notifie.
                </p>
              </>
            )}
            {mode === "embed" && (
              <>
            <CyberTextarea
              label="texte au-dessus de l'embed (optionnel)"
              value={content}
              onChange={setContent}
              placeholder="@Annonces nouvelle mise à jour !"
              botId={botId}
            />
            <p className="-mt-1 font-mono text-[9px] text-muted-foreground/60">
              C&apos;est ici qu&apos;il faut mentionner un rôle : Discord ne notifie jamais une mention placée dans l&apos;embed.
            </p>
              </>
            )}
            <CyberInput
              label="titre"
              value={embedTitle}
              onChange={setEmbedTitle}
              placeholder="Titre de l'annonce"
            />
            <CyberTextarea
              label={mode === "modern" ? "texte" : "description"}
              rows={mode === "modern" ? 12 : 4}
              value={embedDescription}
              onChange={setEmbedDescription}
              placeholder="Contenu de l'annonce…"
              botId={botId}
            />
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
                  couleur (hex sans #)
                </p>
                <div className="flex items-center gap-2">
                  <div
                    className="size-7 shrink-0 rounded border border-dashed"
                    style={{ backgroundColor: previewColor }}
                  />
                  <input
                    type="text"
                    value={embedColor}
                    onChange={(e) => setEmbedColor(e.target.value.replace("#", ""))}
                    placeholder={DEFAULT_COLOR}
                    maxLength={6}
                    className="w-full rounded-lg border border-dashed bg-background py-2.5 pl-3 pr-3 font-mono text-sm text-foreground placeholder-muted-foreground/40 outline-hidden transition focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/10"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
                  {mode === "modern" ? "petite ligne en bas" : "footer"}
                </p>
                <input
                  type="text"
                  value={embedFooter}
                  onChange={(e) => setEmbedFooter(e.target.value)}
                  placeholder="Ton serveur • Annonce"
                  className="w-full rounded-lg border border-dashed bg-background py-2.5 pl-3 pr-3 font-mono text-sm text-foreground placeholder-muted-foreground/40 outline-hidden transition focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/10"
                />
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {[
                    { label: "📅 Date", value: new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) },
                    { label: "🕐 Heure", value: new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) },
                    { label: "📅 Date & heure", value: new Date().toLocaleString("fr-FR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) },
                    { label: "📣 Annonce officielle", value: "Annonce officielle" },
                    { label: "⚠️ Important", value: "Important" },
                    { label: "🔔 Mise à jour", value: "Mise à jour" },
                    { label: "📌 Épinglé", value: "Épinglé" },
                  ].map(({ label, value }) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setEmbedFooter(embedFooter ? `${embedFooter} • ${value}` : value)}
                      className="rounded border border-dashed px-2 py-0.5 font-mono text-[9px] text-muted-foreground/60 transition hover:border-blue-500/30 hover:text-blue-400"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {mode === "embed" && (
              <CyberInput
                label="image (url, optionnel)"
                value={embedImageUrl}
                onChange={setEmbedImageUrl}
                placeholder="https://..."
              />
            )}
          </div>
        )}

        {/* Aperçu Discord */}
        <div className="rounded-xl border border-dashed bg-card p-4 space-y-3">
          <p className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground/60">— aperçu_discord —</p>
          <div className="rounded-lg bg-[#313338] p-3 min-h-[60px]">
            {mode === "text" ? (
              content.trim() ? (
                <p className="text-[#dcddde] text-sm whitespace-pre-line">{content}</p>
              ) : (
                <p className="text-[#a3a6aa] text-[11px] italic">Aucun message rédigé…</p>
              )
            ) : mode === "modern" ? (
              hasContent ? (
                <AnnounceModernPreview
                  botId={botId}
                  title={embedTitle}
                  description={embedDescription}
                  color={colorHex}
                  footer={embedFooter}
                  imageUrl={embedImageUrl}
                />
              ) : (
                <p className="text-[#a3a6aa] text-[11px] italic">Aucun contenu rédigé…</p>
              )
            ) : (
              !embedTitle.trim() && !embedDescription.trim() ? (
                <p className="text-[#a3a6aa] text-[11px] italic">Aucun contenu d'embed rédigé…</p>
              ) : (
                <>
                {content.trim() && (
                  <p className="mb-2 text-[#dcddde] text-sm whitespace-pre-line">{content}</p>
                )}
                <div
                  className="rounded overflow-hidden"
                  style={{ borderLeft: `4px solid ${previewColor}` }}
                >
                  <div className="bg-[#2b2d31] p-3 space-y-1.5">
                    {embedTitle.trim() && (
                      <p className="font-semibold text-white text-sm">{embedTitle}</p>
                    )}
                    {embedDescription.trim() && (
                      <p className="text-[#dcddde] text-xs whitespace-pre-line">{embedDescription}</p>
                    )}
                    {embedImageUrl.trim() && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={embedImageUrl} alt="" className="mt-2 max-w-full rounded" />
                    )}
                    {embedFooter.trim() && (
                      <p className="text-[#a3a6aa] text-[10px] pt-1 border-t border-white/5">{embedFooter}</p>
                    )}
                  </div>
                </div>
                </>
              )
            )}
          </div>
        </div>

        {/* Bouton envoi */}
        <div className="flex justify-end">
          <button
            onClick={submit}
            disabled={!canSend || sending}
            className="flex items-center gap-2 rounded-lg border border-dashed px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send className="size-3.5" />
            {sending
              ? action === "edit" ? "modification..." : "envoi_en_cours..."
              : action === "edit"
                ? "enregistrer_les_modifications"
                : action === "copy"
                  ? "envoyer_la_copie"
                  : "envoyer_maintenant"}
          </button>
        </div>
      </div>
    </div>
  );
}
