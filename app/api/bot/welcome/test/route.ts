import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { decryptIfNeeded } from "@/lib/monitor-crypto";
import { NextResponse } from "next/server";

interface Member {
  nick?: string | null;
  user: { id: string; username: string; global_name?: string | null };
}

// POST : demande au bot d'envoyer le message de bienvenue en privé à un membre
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const { botId, pseudo } = (await request.json().catch(() => ({}))) as { botId?: string; pseudo?: string };
  const query = pseudo?.trim().replace(/^@/, "");
  if (!botId || !query) return NextResponse.json({ error: "Indique ton pseudo Discord" }, { status: 400 });

  const bot = await prisma.discordBot.findFirst({
    where: { id: botId, userId: session.user.id },
    select: { token: true, config: true, moduleWelcome: true, status: true },
  });
  if (!bot?.token) return NextResponse.json({ error: "Bot introuvable ou token manquant" }, { status: 404 });
  if (!bot.moduleWelcome) return NextResponse.json({ error: "Active d'abord le module Welcome" }, { status: 400 });
  if (bot.status !== "ONLINE") return NextResponse.json({ error: "Le bot est hors ligne" }, { status: 400 });

  const guildId = ((bot.config ?? {}) as { guildId?: string }).guildId;
  if (!guildId) return NextResponse.json({ error: "Serveur non configuré" }, { status: 400 });

  const res = await fetch(
    `https://discord.com/api/v10/guilds/${guildId}/members/search?limit=10&query=${encodeURIComponent(query)}`,
    { headers: { Authorization: `Bot ${decryptIfNeeded(bot.token)}` } }
  );
  if (!res.ok) return NextResponse.json({ error: "Impossible de contacter Discord" }, { status: 502 });

  const members = (await res.json()) as Member[];
  const wanted = query.toLowerCase();
  // La recherche Discord est un « commence par » : on exige un nom exact pour
  // ne pas écrire à quelqu'un d'autre.
  const member = members.find((m) =>
    [m.user.username, m.user.global_name, m.nick].some((name) => name?.toLowerCase() === wanted)
  );
  if (!member) {
    return NextResponse.json({ error: `Aucun membre nommé « ${query} » sur le serveur` }, { status: 404 });
  }

  await prisma.botCommand.create({
    data: { botId, command: `WELCOME_TEST_${guildId}_${member.user.id}` },
    select: { id: true },
  });

  return NextResponse.json({ success: true, username: member.user.username });
}
