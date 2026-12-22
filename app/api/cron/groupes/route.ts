import { getMailer } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";
import { materializeDue } from "@/lib/social-groups";
import { NextResponse } from "next/server";

// Appelé toutes les quelques minutes par une tâche planifiée (Authorization: Bearer CRON_SECRET).
// Prépare les publications arrivées à échéance et envoie un seul rappel par e-mail.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  const created = await materializeDue();
  if (created === 0) return NextResponse.json({ created: 0 });

  const pending = await prisma.socialTask.count({ where: { status: "PENDING" } });
  const siteUrl = process.env.SITE_URL ?? "https://gael-dev.fr";
  const link = `${siteUrl}/admin/groupes`;

  try {
    await getMailer().sendMail({
      from: process.env.EMAIL_USER,
      to: process.env.GROUPS_REMINDER_TO ?? "hello@gael-dev.fr",
      subject: `${pending} publication${pending > 1 ? "s" : ""} à poster dans tes groupes`,
      text: `Tu as ${pending} publication${pending > 1 ? "s" : ""} à poster.\n\nOuvre ta file : ${link}`,
    });
  } catch (error) {
    console.error("Rappel des groupes : envoi impossible", error);
    return NextResponse.json({ created, mailed: false }, { status: 502 });
  }
  return NextResponse.json({ created, mailed: true });
}
