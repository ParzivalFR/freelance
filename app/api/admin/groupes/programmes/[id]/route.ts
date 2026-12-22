import { computeNextRun } from "@/lib/social-groups";
import { prisma } from "@/lib/prisma";
import { requireAdmin, unauthorizedResponse } from "@/lib/require-admin";
import { NextResponse } from "next/server";
import { z } from "zod";

const patchSchema = z.object({ enabled: z.boolean() });

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return unauthorizedResponse();
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Données invalides" }, { status: 400 });
  const { id } = await params;

  const schedule = await prisma.socialSchedule.findUnique({ where: { id } });
  if (!schedule) return NextResponse.json({ error: "Programme introuvable" }, { status: 404 });

  // À la reprise d'un programme en pause, on repart de la prochaine occurrence
  const nextRunAt = parsed.data.enabled ? computeNextRun(schedule, new Date()) : schedule.nextRunAt;
  const updated = await prisma.socialSchedule.update({
    where: { id },
    data: { enabled: parsed.data.enabled && nextRunAt !== null, nextRunAt },
  });
  return NextResponse.json(updated);
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return unauthorizedResponse();
  const { id } = await params;
  await prisma.socialSchedule.delete({ where: { id } }).catch(() => null);
  return NextResponse.json({ ok: true });
}
