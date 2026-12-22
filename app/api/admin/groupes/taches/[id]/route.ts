import { prisma } from "@/lib/prisma";
import { requireAdmin, unauthorizedResponse } from "@/lib/require-admin";
import { NextResponse } from "next/server";
import { z } from "zod";

const patchSchema = z.object({ status: z.enum(["DONE", "SKIPPED", "PENDING"]) });

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return unauthorizedResponse();
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Données invalides" }, { status: 400 });
  const { id } = await params;
  const { status } = parsed.data;

  const task = await prisma.socialTask.findUnique({ where: { id } });
  if (!task) return NextResponse.json({ error: "Tâche introuvable" }, { status: 404 });

  const now = new Date();
  const updated = await prisma.socialTask.update({
    where: { id },
    data: { status, doneAt: status === "PENDING" ? null : now },
  });
  // Seul un « Posté » met à jour la date du dernier post du groupe
  if (status === "DONE") {
    await prisma.socialGroup.update({ where: { id: task.groupId }, data: { lastPostedAt: now } });
  }
  return NextResponse.json(updated);
}
