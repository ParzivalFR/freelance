import { prisma } from "@/lib/prisma";
import { requireAdmin, unauthorizedResponse } from "@/lib/require-admin";
import { NextResponse } from "next/server";
import { z } from "zod";

const patchSchema = z.object({
  promoAllowed: z.boolean().optional(),
  minDaysBetween: z.number().int().min(0).max(365).optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return unauthorizedResponse();
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Données invalides" }, { status: 400 });
  const { id } = await params;
  const group = await prisma.socialGroup.update({ where: { id }, data: parsed.data }).catch(() => null);
  if (!group) return NextResponse.json({ error: "Groupe introuvable" }, { status: 404 });
  return NextResponse.json(group);
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return unauthorizedResponse();
  const { id } = await params;
  await prisma.socialGroup.delete({ where: { id } }).catch(() => null);
  return NextResponse.json({ ok: true });
}
