import type { BotConfig, ModuleConfig } from "@/components/dashboard/bot-types";

export interface HealthRole {
  id: string;
  name: string;
  position: number;
  permissions: string;
  managed?: boolean;
}

export interface HealthChannel {
  id: string;
  name: string;
  type: number;
  permission_overwrites?: { id: string; type: number; allow: string; deny: string }[];
}

export interface HealthInput {
  guildId: string;
  botUserId: string;
  botRoleIds: string[];
  roles: HealthRole[];
  channels: HealthChannel[];
  bot: Pick<BotConfig, Extract<keyof BotConfig, `module${string}`>> & { config: ModuleConfig };
  forms: { title: string; reviewChannelId: string | null; acceptRoleId: string | null }[];
  scheduled: { channelId: string }[];
}

export interface HealthIssue {
  id: string;
  severity: "broken" | "partial";
  /** Segment d'URL de la page du module */
  module: string;
  moduleLabel: string;
  title: string;
  detail: string;
  /** Ce qu'il faut faire, en une phrase */
  fix: string;
}

export interface HealthReport {
  issues: HealthIssue[];
  healthy: string[];
}

const bit = (n: number) => BigInt(1) << BigInt(n);
const ADMIN = bit(3);
const VIEW = bit(10);
const SEND = bit(11);

const PERMS = {
  kick: { bit: bit(1), label: "Expulser des membres" },
  ban: { bit: bit(2), label: "Bannir des membres" },
  channels: { bit: bit(4), label: "Gérer les salons" },
  guild: { bit: bit(5), label: "Gérer le serveur" },
  audit: { bit: bit(7), label: "Voir les logs du serveur" },
  messages: { bit: bit(13), label: "Gérer les messages" },
  move: { bit: bit(24), label: "Déplacer des membres" },
  roles: { bit: bit(28), label: "Gérer les rôles" },
  timeout: { bit: bit(40), label: "Exclure temporairement des membres" },
};

export function checkHealth(input: HealthInput): HealthReport {
  const { guildId, botUserId, botRoleIds, roles, channels, bot } = input;
  const c = bot.config;
  const rolesById = new Map(roles.map((r) => [r.id, r]));
  const channelsById = new Map(channels.map((ch) => [ch.id, ch]));
  // Le rôle @everyone porte l'identifiant du serveur
  const mine = roles.filter((r) => r.id === guildId || botRoleIds.includes(r.id));
  const base = mine.reduce((all, r) => all | BigInt(r.permissions), BigInt(0));
  const admin = (base & ADMIN) !== BigInt(0);
  const topPosition = Math.max(0, ...mine.map((r) => r.position));

  const issues: HealthIssue[] = [];
  const checked = new Map<string, string>();

  const channelPerms = (channel: HealthChannel) => {
    const overwrites = channel.permission_overwrites ?? [];
    let perms = base;
    const apply = (allow: bigint, deny: bigint) => {
      perms = (perms & ~deny) | allow;
    };
    const everyone = overwrites.find((o) => o.id === guildId);
    if (everyone) apply(BigInt(everyone.allow), BigInt(everyone.deny));
    const mineOnly = overwrites.filter((o) => o.id !== guildId && botRoleIds.includes(o.id));
    apply(
      mineOnly.reduce((a, o) => a | BigInt(o.allow), BigInt(0)),
      mineOnly.reduce((a, o) => a | BigInt(o.deny), BigInt(0))
    );
    const member = overwrites.find((o) => o.id === botUserId);
    if (member) apply(BigInt(member.allow), BigInt(member.deny));
    return perms;
  };

  const forModule = (module: string, moduleLabel: string) => {
    checked.set(module, moduleLabel);
    const add = (severity: HealthIssue["severity"], key: string, title: string, detail: string, fix: string) => {
      const id = `${module}:${key}`;
      if (!issues.some((i) => i.id === id)) {
        issues.push({ id, severity, module, moduleLabel, title, detail, fix });
      }
    };

    return {
      add,
      perm(name: keyof typeof PERMS, detail: string, severity: HealthIssue["severity"] = "partial") {
        if (admin || (base & PERMS[name].bit) !== BigInt(0)) return;
        const { label } = PERMS[name];
        add(severity, name, `Il manque « ${label} »`, detail, `Active « ${label} » sur le rôle du bot.`);
      },
      /** Salon ou catégorie qui doit seulement exister */
      exists(channelId: string | undefined | null, what: string, detail: string) {
        if (!channelId || channelsById.has(channelId)) return true;
        add("broken", channelId, `${what} a été supprimé`, detail, "Choisis-en un autre dans les réglages.");
        return false;
      },
      /** Salon dans lequel le bot doit écrire */
      writes(channelId: string | undefined | null, what: string, detail: string) {
        if (!channelId || !this.exists(channelId, what, detail)) return;
        const channel = channelsById.get(channelId)!;
        const perms = channelPerms(channel);
        if (admin || ((perms & VIEW) !== BigInt(0) && (perms & SEND) !== BigInt(0))) return;
        add(
          "broken",
          channelId,
          `Le bot ne peut pas écrire dans #${channel.name}`,
          detail,
          "Dans les permissions du salon, autorise le bot à le voir et à y envoyer des messages."
        );
      },
      /** Rôle que le bot doit donner : il doit être sous le sien */
      gives(roleId: string | undefined | null, detail: string) {
        if (!roleId || !this.role(roleId, detail)) return;
        const role = rolesById.get(roleId)!;
        if (role.managed) {
          add("broken", roleId, `Le rôle « ${role.name} » ne peut pas être donné`, detail, "Il appartient à une intégration Discord : choisis un autre rôle.");
        } else if (role.position >= topPosition) {
          add("broken", roleId, `Le rôle « ${role.name} » est au-dessus du rôle du bot`, detail, `Dans les rôles du serveur, place le rôle du bot au-dessus de « ${role.name} ».`);
        }
      },
      role(roleId: string | undefined | null, detail: string) {
        if (!roleId || rolesById.has(roleId)) return true;
        add("broken", roleId, "Un rôle choisi a été supprimé", detail, "Choisis-en un autre dans les réglages.");
        return false;
      },
      missing(key: string, title: string, detail: string) {
        add("partial", key, title, detail, "Complète le réglage sur la page du module.");
      },
    };
  };

  if (bot.moduleWelcome) {
    const m = forModule("welcome", "Bienvenue");
    if (c.channelId) m.writes(c.channelId, "Le salon de bienvenue", "Les arrivées ne sont pas annoncées.");
    else if (!c.welcomeDm && !c.antiRaidEnabled && !c.autoRoleIds?.length) {
      m.missing("channel", "Aucun salon de bienvenue", "Le module est allumé mais n'envoie rien.");
    }
    if (c.goodbyeEnabled) m.writes(c.goodbyeChannelId, "Le salon des départs", "Les départs ne sont pas annoncés.");
    if (c.autoRoleIds?.length) {
      m.perm("roles", "Aucun rôle n'est donné à l'arrivée.", "broken");
      for (const id of c.autoRoleIds) m.gives(id, "Les nouveaux ne le reçoivent pas.");
    }
    if (c.antiRaidEnabled) {
      const action = c.antiRaidAction ?? "kick";
      m.perm(action === "ban" ? "ban" : action === "mute" ? "timeout" : "kick", "L'anti-raid repère les comptes mais les laisse entrer.");
    }
  }

  if (bot.moduleModeration) {
    const m = forModule("moderation", "Modération");
    m.perm("ban", "La commande de bannissement échoue.");
    m.perm("kick", "La commande d'expulsion échoue.");
    m.perm("timeout", "Personne ne peut être rendu muet.");
    m.perm("messages", "Les messages ne peuvent pas être supprimés.");
    m.writes(c.logChannelId, "Le salon des sanctions", "Les sanctions ne sont notées nulle part.");
  }

  if (bot.moduleTickets) {
    const m = forModule("tickets", "Tickets");
    m.perm("channels", "Aucun ticket ne peut être ouvert.", "broken");
    m.exists(c.categoryId, "La catégorie des tickets", "Les tickets ne peuvent pas être créés au bon endroit.");
    m.role(c.staffRoleId, "Le staff ne voit pas les tickets.");
    m.writes(c.logChannelId, "Le salon des transcripts", "Les tickets fermés ne sont plus archivés.");
  }

  if (bot.moduleLog) {
    const m = forModule("logs", "Logs");
    const keys = ["logsChannelId", "logsChannelMembers", "logsChannelModeration", "logsChannelTickets", "logsChannelLevels", "logsChannelDiscord", "logsChannelSurveys", "logsChannelGiveaway"] as const;
    if (!keys.some((k) => c[k])) m.missing("channel", "Aucun salon de logs", "Rien n'est journalisé.");
    for (const k of keys) m.writes(c[k], "Un salon de logs", "Une partie du journal est perdue.");
    m.perm("audit", "Le bot ne sait pas qui a fait quoi.");
  }

  if (bot.moduleLevel) {
    const m = forModule("levels", "Niveaux");
    m.writes(c.levelAnnounceChannel, "Le salon des montées de niveau", "Les montées de niveau ne sont pas annoncées.");
    if (c.levelRewards?.length) {
      m.perm("roles", "Les rôles de récompense ne sont pas donnés.", "broken");
      for (const r of c.levelRewards) m.gives(r.roleId, "La récompense de niveau n'est pas donnée.");
    }
  }

  if (bot.moduleVerification) {
    const m = forModule("verification", "Vérification");
    if (!c.verificationVerifiedRoleId && !c.verificationUnverifiedRoleId) {
      m.missing("roles", "Aucun rôle de vérification", "Cliquer sur le bouton ne change rien.");
    }
    m.perm("roles", "La vérification ne peut donner aucun rôle.", "broken");
    m.gives(c.verificationVerifiedRoleId, "Les membres vérifiés ne le reçoivent pas.");
    m.gives(c.verificationUnverifiedRoleId, "Les nouveaux ne sont pas mis à part.");
    m.writes(c.verificationChannelId, "Le salon de vérification", "Le bouton de vérification ne peut pas être publié.");
    m.writes(c.verificationLogChannelId, "Le salon de suivi des vérifications", "Les vérifications ne sont pas notées.");
  }

  if (bot.moduleHoneypot) {
    const m = forModule("honeypot", "Salon piège");
    if (!c.honeypotChannelId) m.missing("channel", "Aucun salon piège choisi", "Le piège n'attrape personne.");
    m.exists(c.honeypotChannelId, "Le salon piège", "Le piège n'attrape personne.");
    m.perm("ban", "Les bots piégés ne sont pas bannis.", "broken");
    m.writes(c.honeypotEmbedChannelId, "Le salon de l'avertissement", "L'avertissement ne peut pas être publié.");
  }

  if (bot.moduleAntinuke && c.antinukeEnabled) {
    const m = forModule("antinuke", "Anti-destruction");
    m.perm("audit", "Le bot ne voit pas qui supprime quoi.", "broken");
    const action = c.antinukeAction ?? "strip_roles";
    m.perm(action === "ban" ? "ban" : action === "kick" ? "kick" : "roles", "L'auteur n'est pas arrêté.", "broken");
    m.writes(c.antinukeLogChannelId, "Le salon d'alerte", "Tu n'es pas prévenu d'une attaque.");
    m.role(c.antinukeWhitelistRoleId, "Plus personne n'est exempté.");
  }

  if (bot.moduleTempchannels) {
    const m = forModule("tempchannels", "Salons temporaires");
    if (!c.tempChannelsTriggerChannelId) m.missing("trigger", "Aucun salon vocal déclencheur", "Aucun salon temporaire n'est créé.");
    m.exists(c.tempChannelsTriggerChannelId, "Le salon vocal déclencheur", "Aucun salon temporaire n'est créé.");
    m.exists(c.tempChannelsCategoryId, "La catégorie des salons temporaires", "Les salons ne sont pas créés au bon endroit.");
    m.perm("channels", "Aucun salon ne peut être créé.", "broken");
    m.perm("move", "Le membre n'est pas déplacé dans son salon.", "broken");
  }

  if (bot.moduleStarboard) {
    const m = forModule("starboard", "Starboard");
    if (!c.starboardChannelId) m.missing("channel", "Aucun salon de starboard", "Les messages étoilés ne sont pas repris.");
    m.writes(c.starboardChannelId, "Le salon de starboard", "Les messages étoilés ne sont pas repris.");
  }

  if (bot.moduleBooster) {
    const m = forModule("booster", "Booster");
    if (c.boosterRoleId) {
      m.perm("roles", "Le rôle des boosters n'est pas donné.", "broken");
      m.gives(c.boosterRoleId, "Les boosters ne le reçoivent pas.");
    }
    m.writes(c.boosterAnnounceChannelId, "Le salon d'annonce des boosts", "Les boosts ne sont pas annoncés.");
  }

  if (bot.moduleInvites) {
    const m = forModule("invites", "Invitations");
    m.perm("guild", "Le bot ne peut pas savoir qui a invité qui.", "broken");
    m.writes(c.invitesJoinAnnounceChannelId, "Le salon des arrivées invitées", "Les invitations ne sont pas annoncées.");
    m.writes(c.invitesLeaveAnnounceChannelId, "Le salon des départs invités", "Les départs ne sont pas annoncés.");
  }

  if (bot.moduleBirthday) {
    const m = forModule("birthday", "Anniversaires");
    const b = c.birthday ?? {};
    if (!b.channelId) m.missing("channel", "Aucun salon d'anniversaires", "Aucun anniversaire n'est souhaité.");
    m.writes(b.channelId, "Le salon des anniversaires", "Aucun anniversaire n'est souhaité.");
    if (b.roleId) {
      m.perm("roles", "Le rôle d'anniversaire n'est pas donné.", "broken");
      m.gives(b.roleId, "Le rôle d'anniversaire n'est pas donné.");
    }
  }

  if (bot.moduleSuggestions) {
    const m = forModule("suggestions", "Suggestions");
    if (!c.suggestions?.channelId) m.missing("channel", "Aucun salon de suggestions", "La commande de suggestion échoue.");
    m.writes(c.suggestions?.channelId, "Le salon des suggestions", "La commande de suggestion échoue.");
    m.role(c.suggestions?.approveRoleId, "Plus personne ne peut valider les suggestions.");
  }

  if (bot.moduleReactionRoles) {
    const m = forModule("reaction-roles", "Reaction Roles");
    const panels = c.reactionRoles ?? [];
    if (panels.length) m.perm("roles", "Les boutons ne donnent aucun rôle.", "broken");
    for (const panel of panels) {
      m.writes(panel.channelId, `Le salon du panneau « ${panel.title} »`, "Le panneau ne peut pas être publié.");
      for (const button of panel.buttons) m.gives(button.roleId, `Le bouton « ${button.label} » échoue.`);
    }
  }

  if (bot.moduleApplications) {
    const m = forModule("applications", "Candidatures");
    for (const form of input.forms) {
      m.writes(form.reviewChannelId, "Le salon de relecture", `Les réponses à « ${form.title} » sont perdues.`);
      if (form.acceptRoleId) {
        m.perm("roles", "Les candidats acceptés ne reçoivent pas leur rôle.");
        m.gives(form.acceptRoleId, `Les acceptés à « ${form.title} » ne le reçoivent pas.`);
      }
    }
  }

  if (bot.moduleScheduler) {
    const m = forModule("scheduler", "Messages programmés");
    for (const s of input.scheduled) m.writes(s.channelId, "Le salon d'un message programmé", "Ce message ne partira pas.");
  }

  if (bot.moduleSurvey) {
    const m = forModule("polls", "Sondages");
    m.writes(c.pollChannelId, "Le salon des sondages", "Les sondages ne peuvent pas être publiés.");
    m.role(c.pollManagerRoleId, "Plus personne ne peut créer de sondage.");
  }

  if (bot.moduleGiveaway) {
    const m = forModule("giveaway", "Giveaway");
    m.writes(c.giveawayDefaultChannelId, "Le salon des giveaways", "Les giveaways ne peuvent pas être publiés.");
    m.role(c.giveawayManagerRoleId, "Plus personne ne peut gérer les giveaways.");
  }

  issues.sort((a, b) => Number(a.severity === "partial") - Number(b.severity === "partial"));
  const healthy = [...checked]
    .filter(([module]) => !issues.some((i) => i.module === module))
    .map(([, label]) => label);
  return { issues, healthy };
}
