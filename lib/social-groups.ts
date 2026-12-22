import { prisma } from "@/lib/prisma";

export type Recurrence = "ONCE" | "WEEKLY" | "MONTHLY";

export interface ScheduleRule {
  recurrence: string;
  weekday: number | null;
  dayOfMonth: number | null;
  onceDate: string | null;
  time: string;
}

const paris = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parisParts(date: Date) {
  const get = Object.fromEntries(paris.formatToParts(date).map((p) => [p.type, Number(p.value)]));
  return { year: get.year, month: get.month, day: get.day, hour: get.hour, minute: get.minute };
}

/** Instant UTC qui correspond à une heure affichée à Paris (gère l'heure d'été). */
function fromParisWall(year: number, month: number, day: number, hour: number, minute: number): Date {
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const offsetAt = (instant: number) => {
    const p = parisParts(new Date(instant));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(instant / 60000) * 60000;
  };
  let instant = wall - offsetAt(wall);
  instant = wall - offsetAt(instant);
  return new Date(instant);
}

const parseTime = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return { h: h || 0, m: m || 0 };
};

/** Prochaine occurrence strictement après `after`, ou null s'il n'y en a plus. */
export function computeNextRun(rule: ScheduleRule, after: Date): Date | null {
  const { h, m } = parseTime(rule.time);

  if (rule.recurrence === "ONCE") {
    if (!rule.onceDate) return null;
    const [y, mo, d] = rule.onceDate.split("-").map(Number);
    return fromParisWall(y, mo, d, h, m);
  }

  const start = parisParts(after);
  for (let offset = 0; offset < 400; offset++) {
    const day = new Date(Date.UTC(start.year, start.month - 1, start.day + offset));
    const y = day.getUTCFullYear();
    const mo = day.getUTCMonth() + 1;
    const d = day.getUTCDate();

    let matches = false;
    if (rule.recurrence === "WEEKLY") {
      matches = day.getUTCDay() === rule.weekday;
    } else if (rule.recurrence === "MONTHLY" && rule.dayOfMonth) {
      const lastDay = new Date(Date.UTC(y, mo, 0)).getUTCDate();
      matches = d === Math.min(rule.dayOfMonth, lastDay);
    }
    if (!matches) continue;

    const at = fromParisWall(y, mo, d, h, m);
    if (at > after) return at;
  }
  return null;
}

/**
 * Transforme les programmes arrivés à échéance en tâches « à poster ».
 * Le verrou (updateMany sur nextRunAt) évite les doublons si la page et le
 * rappel automatique passent en même temps.
 */
export async function materializeDue(now = new Date()) {
  const due = await prisma.socialSchedule.findMany({
    where: { enabled: true, nextRunAt: { lte: now } },
    include: { post: true },
  });

  let created = 0;
  for (const schedule of due) {
    const runAt = schedule.nextRunAt!;
    const nextRunAt = schedule.recurrence === "ONCE" ? null : computeNextRun(schedule, now);

    const claimed = await prisma.socialSchedule.updateMany({
      where: { id: schedule.id, nextRunAt: runAt },
      data: {
        runCount: { increment: 1 },
        nextRunAt,
        enabled: schedule.recurrence !== "ONCE" && nextRunAt !== null,
      },
    });
    if (claimed.count === 0) continue;

    const variants = (schedule.post.variants as string[]).filter((v) => v.trim());
    if (!variants.length) continue;
    const groupIds = schedule.groupIds as string[];
    const groups = await prisma.socialGroup.findMany({ where: { id: { in: groupIds }, promoAllowed: true } });
    const ordered = groupIds.map((id) => groups.find((g) => g.id === id)).filter((g) => !!g);

    const tasks = ordered.map((group, i) => {
      const variantIndex = (i + schedule.runCount) % variants.length;
      return {
        scheduleId: schedule.id,
        groupId: group.id,
        text: variants[variantIndex],
        variantIndex,
        dueAt: runAt,
      };
    });
    await prisma.socialTask.createMany({ data: tasks });
    created += tasks.length;
  }
  return created;
}
