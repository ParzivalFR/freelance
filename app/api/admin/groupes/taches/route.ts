import { materializeDue } from "@/lib/social-groups";
import { prisma } from "@/lib/prisma";
import { requireAdmin, unauthorizedResponse } from "@/lib/require-admin";
import { NextResponse } from "next/server";

// GET : la file « à poster ». Les programmes arrivés à échéance y sont ajoutés au passage.
export async function GET() {
  if (!(await requireAdmin())) return unauthorizedResponse();
  await materializeDue();

  const since = new Date(Date.now() - 24 * 3600 * 1000);
  const tasks = await prisma.socialTask.findMany({
    where: { OR: [{ status: "PENDING" }, { status: "DONE", doneAt: { gte: since } }] },
    include: { group: { select: { name: true, url: true, lastPostedAt: true, minDaysBetween: true } } },
    orderBy: { dueAt: "asc" },
  });
  return NextResponse.json(tasks);
}
