"use client";

import type { ReactNode } from "react";
import { useDiscordData } from "@/components/dashboard/discord-select";
import { splitSections } from "@/lib/announce-modern";

/** Imitation du rendu Discord : titres, petites lignes, gras et mentions seulement. */
export function AnnounceModernPreview({
  botId,
  title,
  description,
  color,
  footer,
  imageUrl,
}: {
  botId: string;
  title: string;
  description: string;
  color: string;
  footer: string;
  imageUrl: string;
}) {
  const { data } = useDiscordData(botId);
  const sections = splitSections(description);

  const inline = (value: string): ReactNode =>
    value.split(/(<#\d+>|<@&\d+>|@everyone|@here|\*\*[^*]+\*\*)/g).map((part, i) => {
      const channel = part.match(/^<#(\d+)>$/);
      const role = part.match(/^<@&(\d+)>$/);
      let mention: string | null = null;
      if (channel) mention = `# ${data?.channels.find((c) => c.id === channel[1])?.name ?? "salon"}`;
      else if (role) mention = `@${data?.roles.find((r) => r.id === role[1])?.name ?? "rôle"}`;
      else if (part === "@everyone" || part === "@here") mention = part;
      if (mention)
        return (
          <span key={i} className="rounded bg-[#3c4270] px-0.5 text-[#c9cdfb]">
            {mention}
          </span>
        );
      if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
      return part;
    });

  const lines = (value: string) =>
    value.split("\n").map((line, i) => {
      const heading = line.match(/^#{1,3} (.*)$/);
      if (heading)
        return (
          <p key={i} className="text-base font-bold text-white">
            {inline(heading[1])}
          </p>
        );
      if (line.startsWith("-# "))
        return (
          <p key={i} className="text-[11px] text-[#949ba4]">
            {inline(line.slice(3))}
          </p>
        );
      return (
        <p key={i} className="min-h-[1lh] whitespace-pre-wrap break-words">
          {inline(line)}
        </p>
      );
    });

  const hex = color.replace("#", "");

  return (
    <div
      className="space-y-3 rounded-lg border border-[#3f4147] bg-[#2b2d31] p-3 text-[13px] leading-relaxed text-[#dbdee1]"
      style={{ borderLeft: `4px solid #${/^[0-9a-f]{6}$/i.test(hex) ? hex : "393a41"}` }}
    >
      {imageUrl.trim() && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" className="max-w-full rounded-md" />
      )}
      {title.trim() && <p className="text-lg font-bold text-white">{inline(title)}</p>}
      {sections.map((section, i) => (
        <div key={i} className={i > 0 || title.trim() ? "border-t border-[#45474e] pt-3" : ""}>
          {lines(section)}
        </div>
      ))}
      {footer.trim() && <p className="text-[11px] text-[#949ba4]">{inline(footer)}</p>}
    </div>
  );
}
