import { auth } from "@/lib/auth";
import { checkHealth, type HealthInput } from "@/lib/bot-health";
import { decryptIfNeeded } from "@/lib/monitor-crypto";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

// GET : ce qui empêche les modules allumés de fonctionner sur le serveur
export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const botId = new URL(request.url).searchParams.get("botId");
  if (!botId) return NextResponse.json({ error: "botId manquant" }, { status: 400 });

  const bot = await prisma.discordBot.findFirst({ where: { id: botId, userId: session.user.id } });
  if (!bot) return NextResponse.json({ error: "Bot introuvable" }, { status: 404 });

  const config = (bot.config ?? {}) as HealthInput["bot"]["config"];
  const guildId = config.guildId;
  if (!bot.token || !guildId) return NextResponse.json({ error: "Bot non configuré" }, { status: 400 });

  const headers = { Authorization: `Bot ${decryptIfNeeded(bot.token)}` };
  const api = "https://discord.com/api/v10";
  const unreachable = () => NextResponse.json({ error: "Impossible de contacter Discord" }, { status: 502 });

  const meRes = await fetch(`${api}/users/@me`, { headers });
  if (!meRes.ok) return unreachable();
  const me = (await meRes.json()) as { id: string };

  const [memberRes, rolesRes, channelsRes] = await Promise.all([
    fetch(`${api}/guilds/${guildId}/members/${me.id}`, { headers }),
    fetch(`${api}/guilds/${guildId}/roles`, { headers }),
    fetch(`${api}/guilds/${guildId}/channels`, { headers }),
  ]);
  if (!memberRes.ok || !rolesRes.ok || !channelsRes.ok) return unreachable();

  const [forms, scheduled] = await Promise.all([
    prisma.applicationForm.findMany({
      where: { botId, guildId, enabled: true },
      select: { title: true, reviewChannelId: true, acceptRoleId: true },
    }),
    prisma.scheduledMessage.findMany({
      where: { botId, guildId, enabled: true },
      select: { channelId: true },
    }),
  ]);

  const member = (await memberRes.json()) as { roles: string[] };

  return NextResponse.json(
    checkHealth({
      guildId,
      botUserId: me.id,
      botRoleIds: member.roles,
      roles: (await rolesRes.json()) as HealthInput["roles"],
      channels: (await channelsRes.json()) as HealthInput["channels"],
      bot: { ...bot, config },
      forms,
      scheduled,
    })
  );
}
