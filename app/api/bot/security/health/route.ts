import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { decryptIfNeeded } from "@/lib/monitor-crypto";
import { NextResponse } from "next/server";

const PERMISSIONS = {
  kick: BigInt(1) << BigInt(1),
  ban: BigInt(1) << BigInt(2),
  administrator: BigInt(1) << BigInt(3),
  manageGuild: BigInt(1) << BigInt(5),
  auditLog: BigInt(1) << BigInt(7),
  manageMessages: BigInt(1) << BigInt(13),
  manageRoles: BigInt(1) << BigInt(28),
  timeout: BigInt(1) << BigInt(40),
};

// GET : les permissions que le rôle du bot a sur le serveur (hors réglages par salon)
export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const botId = new URL(request.url).searchParams.get("botId");
  if (!botId) return NextResponse.json({ error: "botId manquant" }, { status: 400 });

  const bot = await prisma.discordBot.findFirst({
    where: { id: botId, userId: session.user.id },
    select: { token: true, config: true },
  });
  const guildId = ((bot?.config ?? {}) as { guildId?: string }).guildId;
  if (!bot?.token || !guildId) return NextResponse.json({ error: "Bot non configuré" }, { status: 400 });

  const headers = { Authorization: `Bot ${decryptIfNeeded(bot.token)}` };
  const api = "https://discord.com/api/v10";
  const meRes = await fetch(`${api}/users/@me`, { headers });
  if (!meRes.ok) return NextResponse.json({ error: "Impossible de contacter Discord" }, { status: 502 });
  const me = (await meRes.json()) as { id: string };

  const [memberRes, rolesRes] = await Promise.all([
    fetch(`${api}/guilds/${guildId}/members/${me.id}`, { headers }),
    fetch(`${api}/guilds/${guildId}/roles`, { headers }),
  ]);
  if (!memberRes.ok || !rolesRes.ok) {
    return NextResponse.json({ error: "Impossible de contacter Discord" }, { status: 502 });
  }

  const member = (await memberRes.json()) as { roles: string[] };
  const roles = (await rolesRes.json()) as { id: string; permissions: string }[];
  // Le rôle @everyone porte l'identifiant du serveur
  const bits = roles
    .filter((r) => r.id === guildId || member.roles.includes(r.id))
    .reduce((all, r) => all | BigInt(r.permissions), BigInt(0));
  const admin = (bits & PERMISSIONS.administrator) !== BigInt(0);

  return NextResponse.json({
    permissions: Object.fromEntries(
      Object.entries(PERMISSIONS).map(([name, bit]) => [name, admin || (bits & bit) !== BigInt(0)])
    ),
  });
}
