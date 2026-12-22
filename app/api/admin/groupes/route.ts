import { prisma } from "@/lib/prisma";
import { requireAdmin, unauthorizedResponse } from "@/lib/require-admin";
import { NextResponse } from "next/server";
import { z } from "zod";

const groupSchema = z.object({
  name: z.string().trim().min(1).max(120),
  url: z.string().trim().url().max(300),
  promoAllowed: z.boolean(),
  minDaysBetween: z.number().int().min(0).max(365),
  notes: z.string().trim().max(500).optional(),
});

export async function GET() {
  if (!(await requireAdmin())) return unauthorizedResponse();
  const groups = await prisma.socialGroup.findMany({ orderBy: { name: "asc" } });
  return NextResponse.json(groups);
}

export async function POST(request: Request) {
  if (!(await requireAdmin())) return unauthorizedResponse();
  const parsed = groupSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Données invalides" }, { status: 400 });
  const group = await prisma.socialGroup.create({ data: parsed.data });
  return NextResponse.json(group, { status: 201 });
}
