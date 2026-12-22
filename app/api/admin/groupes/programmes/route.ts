import { computeNextRun } from "@/lib/social-groups";
import { prisma } from "@/lib/prisma";
import { requireAdmin, unauthorizedResponse } from "@/lib/require-admin";
import { NextResponse } from "next/server";
import { z } from "zod";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const createSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    variants: z.array(z.string().trim().max(5000)).min(1).max(3),
    groupIds: z.array(z.string()).min(1).max(500),
    recurrence: z.enum(["ONCE", "WEEKLY", "MONTHLY"]),
    time,
    weekday: z.number().int().min(0).max(6).optional(),
    dayOfMonth: z.number().int().min(1).max(31).optional(),
    onceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .refine((v) => v.variants.some((t) => t.length > 0), { message: "Texte vide" })
  .refine((v) => v.recurrence !== "WEEKLY" || v.weekday !== undefined)
  .refine((v) => v.recurrence !== "MONTHLY" || v.dayOfMonth !== undefined)
  .refine((v) => v.recurrence !== "ONCE" || v.onceDate !== undefined);

export async function GET() {
  if (!(await requireAdmin())) return unauthorizedResponse();
  const schedules = await prisma.socialSchedule.findMany({
    include: { post: { select: { title: true } } },
    orderBy: [{ enabled: "desc" }, { nextRunAt: "asc" }],
  });
  return NextResponse.json(schedules);
}

export async function POST(request: Request) {
  if (!(await requireAdmin())) return unauthorizedResponse();
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Données invalides" }, { status: 400 });
  const v = parsed.data;

  const rule = {
    recurrence: v.recurrence,
    weekday: v.recurrence === "WEEKLY" ? (v.weekday ?? null) : null,
    dayOfMonth: v.recurrence === "MONTHLY" ? (v.dayOfMonth ?? null) : null,
    onceDate: v.recurrence === "ONCE" ? (v.onceDate ?? null) : null,
    time: v.time,
  };
  // Une publication « une fois » dont l'heure est passée tombe tout de suite dans la file
  const nextRunAt = computeNextRun(rule, new Date());

  const schedule = await prisma.socialSchedule.create({
    data: {
      ...rule,
      groupIds: v.groupIds,
      nextRunAt,
      post: { create: { title: v.title, variants: v.variants.filter((t) => t.length > 0) } },
    },
  });
  return NextResponse.json(schedule, { status: 201 });
}
