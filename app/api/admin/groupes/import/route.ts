import { prisma } from "@/lib/prisma";
import { requireAdmin, unauthorizedResponse } from "@/lib/require-admin";
import { parseGroupList } from "@/lib/social-import";
import { NextResponse } from "next/server";
import { z } from "zod";

const MAX_GROUPS = 300;
const bodySchema = z.object({ text: z.string().max(60_000) });

// POST : crée d'un coup les groupes d'une liste collée (un par ligne). Les liens déjà connus sont ignorés.
export async function POST(request: Request) {
  if (!(await requireAdmin())) return unauthorizedResponse();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Données invalides" }, { status: 400 });

  const { groups, invalid } = parseGroupList(parsed.data.text);
  if (groups.length > MAX_GROUPS) {
    return NextResponse.json({ error: `Maximum ${MAX_GROUPS} groupes à la fois` }, { status: 400 });
  }

  const existing = await prisma.socialGroup.findMany({ select: { url: true } });
  const known = new Set(existing.map((g) => g.url.replace(/\/$/, "").toLowerCase()));
  const fresh = groups.filter((g) => !known.has(g.url.toLowerCase()));

  if (fresh.length) await prisma.socialGroup.createMany({ data: fresh });
  return NextResponse.json({ created: fresh.length, skipped: groups.length - fresh.length, invalid });
}
