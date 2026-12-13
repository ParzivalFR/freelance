import type { BotConfig, ModuleConfig } from "@/components/dashboard/bot-types";

export type SecurityLevel = "relaxed" | "normal" | "strict";

type Flag = "moduleWelcome" | "moduleModeration" | "moduleHoneypot" | "moduleVerification" | "moduleAntinuke";

export interface SecurityChange {
  config: Partial<ModuleConfig>;
  flags: Partial<Record<Flag, boolean>>;
}

export const LEVELS: { key: SecurityLevel; name: string; desc: string; items: string[] }[] = [
  { key: "relaxed", name: "Détendu", desc: "Serveur entre amis", items: ["Anti-spam", "Salon piège s'il est choisi"] },
  {
    key: "normal",
    name: "Normal",
    desc: "Serveur public",
    items: ["Anti-spam et invitations", "Comptes de moins de 7 jours refusés", "Anti-destruction (Pro)"],
  },
  {
    key: "strict",
    name: "Strict",
    desc: "Sous attaque",
    items: ["Tout « Normal »", "Tous les liens bloqués", "Comptes de moins de 30 jours refusés", "Vérification si ses rôles sont choisis"],
  },
];

export const isPaid = (bot: BotConfig) => bot.plan === "PRO" || bot.plan === "MANAGED";

export const hasVerificationRoles = (c: ModuleConfig) =>
  !!(c.verificationVerifiedRoleId || c.verificationUnverifiedRoleId);

// Une protection n'est active que si son module est chargé ET son réglage allumé
export function protections(bot: BotConfig) {
  const c = bot.config;
  const automod = bot.moduleModeration && !!c.automodEnabled;
  return {
    spam: automod && !!c.automodAntiSpam,
    duplicate: automod && !!c.automodAntiDuplicate,
    invites: automod && !!c.automodAntiInvite,
    links: automod && !!c.automodAntiLinks,
    words: automod && !!c.automodBadWords?.trim(),
    honeypot: bot.moduleHoneypot && !!c.honeypotChannelId,
    verification: isPaid(bot) && bot.moduleVerification && hasVerificationRoles(c),
    accounts: bot.moduleWelcome && !!c.antiRaidEnabled,
    joinRate: bot.moduleWelcome && !!c.antiRaidEnabled && !!c.antiRaidJoinRateLimit,
    antinuke: isPaid(bot) && bot.moduleAntinuke && !!c.antinukeEnabled,
  };
}

/**
 * Ce qu'un niveau change. Il ne touche jamais aux textes ni aux salons, et
 * n'éteint ni le salon piège ni la vérification (on pourrait enfermer des
 * membres dehors).
 */
export function levelChange(level: SecurityLevel, bot: BotConfig): SecurityChange {
  const c = bot.config;
  const strict = level === "strict";
  const relaxed = level === "relaxed";

  const config: Partial<ModuleConfig> = {
    automodEnabled: true,
    automodAntiSpam: true,
    automodAntiDuplicate: true,
    automodAntiInvite: !relaxed,
    automodAntiLinks: strict,
    automodAction: c.automodAction ?? "timeout",
    antiRaidEnabled: !relaxed,
  };
  const flags: SecurityChange["flags"] = { moduleModeration: true };

  if (!relaxed) {
    config.antiRaidMinAccountAgeDays = strict ? 30 : 7;
    config.antiRaidAction = c.antiRaidAction ?? "kick";
    config.antiRaidJoinRateLimit = c.antiRaidJoinRateLimit ?? (strict ? 5 : 10);
    flags.moduleWelcome = true;
  }
  if (c.honeypotChannelId) flags.moduleHoneypot = true;
  if (isPaid(bot)) {
    config.antinukeEnabled = !relaxed;
    if (!relaxed) flags.moduleAntinuke = true;
    if (strict && hasVerificationRoles(c)) flags.moduleVerification = true;
  }
  return { config, flags };
}

/** Le niveau qui correspond aux réglages actuels, ou null s'ils sont sur mesure. */
export function currentLevel(bot: BotConfig): SecurityLevel | null {
  const on = protections(bot);
  const age = bot.config.antiRaidMinAccountAgeDays ?? 7;
  const nuke = isPaid(bot) ? on.antinuke : null;
  if (!on.spam) return null;
  if (!on.invites && !on.links && !on.accounts && !nuke) return "relaxed";
  if (!on.invites || !on.accounts || nuke === false) return null;
  if (on.links && age >= 30) return "strict";
  return !on.links && age === 7 ? "normal" : null;
}
