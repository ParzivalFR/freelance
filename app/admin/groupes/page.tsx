"use client";

import { PageHeader, SectionTitle } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/use-toast";
import { Check, ClipboardCopy, Loader2, Plus, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

interface Task {
  id: string;
  text: string;
  status: "PENDING" | "DONE" | "SKIPPED";
  group: { name: string; url: string; lastPostedAt: string | null; minDaysBetween: number };
}

interface Schedule {
  id: string;
  recurrence: "ONCE" | "WEEKLY" | "MONTHLY";
  weekday: number | null;
  dayOfMonth: number | null;
  time: string;
  groupIds: string[];
  enabled: boolean;
  nextRunAt: string | null;
  post: { title: string };
}

const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

const whenFormat = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

const daysSince = (iso: string | null) =>
  iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000) : null;

function rhythm(s: Schedule) {
  if (s.recurrence === "WEEKLY") return `Chaque ${DAYS[s.weekday ?? 0]} à ${s.time}`;
  if (s.recurrence === "MONTHLY") return `Le ${s.dayOfMonth} de chaque mois à ${s.time}`;
  return "Une seule fois";
}

export default function GroupesPage() {
  const { toast } = useToast();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [t, s] = await Promise.all([
      fetch("/api/admin/groupes/taches").then((r) => (r.ok ? r.json() : [])),
      fetch("/api/admin/groupes/programmes").then((r) => (r.ok ? r.json() : [])),
    ]);
    setTasks(t);
    setSchedules(s);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const call = async (key: string, url: string, init: RequestInit, error: string) => {
    setBusy(key);
    try {
      const res = await fetch(url, { headers: { "Content-Type": "application/json" }, ...init });
      if (!res.ok) throw new Error();
      await load();
    } catch {
      toast({ title: "Erreur", description: error, variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  const setStatus = (id: string, status: Task["status"]) =>
    call(id, `/api/admin/groupes/taches/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }, "Mise à jour impossible.");

  const copyAndOpen = async (task: Task) => {
    try {
      await navigator.clipboard.writeText(task.text);
      toast({ title: "Texte copié", description: "Colle-le dans le groupe, puis reviens cliquer sur « Posté »." });
    } catch {
      toast({ title: "Copie impossible", description: "Sélectionne le texte à la main.", variant: "destructive" });
    }
    window.open(task.group.url, "_blank", "noopener");
  };

  const pending = tasks?.filter((t) => t.status === "PENDING") ?? [];
  const done = tasks?.filter((t) => t.status === "DONE") ?? [];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="publication"
        title="Poster dans "
        titleAccent="les groupes"
        description="Les publications arrivées à échéance apparaissent ici. Tu copies, tu colles dans le groupe, tu cliques sur « Posté »."
        actions={
          <Button asChild>
            <Link href="/admin/groupes/nouveau">
              <Plus className="size-4" /> Nouveau post
            </Link>
          </Button>
        }
      />

      <section className="space-y-3">
        <SectionTitle>à poster</SectionTitle>
        {tasks === null ? (
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        ) : pending.length === 0 ? (
          <p className="rounded-xl border bg-card px-4 py-6 text-sm text-muted-foreground">
            Rien à poster pour l&apos;instant. Programme un post, il apparaîtra ici le jour dit.
          </p>
        ) : (
          pending.map((task) => {
            const since = daysSince(task.group.lastPostedAt);
            const tooEarly = since !== null && since < task.group.minDaysBetween;
            return (
              <div key={task.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3">
                <div className="min-w-0 flex-1 basis-72">
                  <p className="font-semibold">{task.group.name}</p>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{task.text}</p>
                  {tooEarly && (
                    <p className="mt-1 text-xs font-medium text-amber-600">
                      Dernier post il y a {since} j : ce groupe demande {task.group.minDaysBetween} j entre deux posts.
                    </p>
                  )}
                </div>
                <Button onClick={() => copyAndOpen(task)}>
                  <ClipboardCopy className="size-4" /> Copier et ouvrir le groupe
                </Button>
                <Button variant="outline" disabled={busy === task.id} onClick={() => setStatus(task.id, "DONE")}>
                  <Check className="size-4" /> Posté
                </Button>
                <Button variant="ghost" disabled={busy === task.id} onClick={() => setStatus(task.id, "SKIPPED")}>
                  Passer
                </Button>
              </div>
            );
          })
        )}
      </section>

      {done.length > 0 && (
        <section className="space-y-3">
          <SectionTitle>posté aujourd&apos;hui</SectionTitle>
          {done.map((task) => (
            <div key={task.id} className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3">
              <Check className="size-4 text-brand" />
              <p className="flex-1 text-sm">{task.group.name}</p>
              <Button variant="ghost" size="sm" disabled={busy === task.id} onClick={() => setStatus(task.id, "PENDING")}>
                <Undo2 className="size-4" /> Annuler
              </Button>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-3">
        <SectionTitle>programmés</SectionTitle>
        {schedules.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun programme.</p>
        ) : (
          schedules.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3">
              <div className="min-w-0 flex-1 basis-64">
                <p className="font-semibold">{s.post.title}</p>
                <p className="text-sm text-muted-foreground">
                  {rhythm(s)} · {s.groupIds.length} groupe{s.groupIds.length > 1 ? "s" : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  {s.enabled && s.nextRunAt ? `Prochain : ${whenFormat.format(new Date(s.nextRunAt))}` : "En pause ou terminé"}
                </p>
              </div>
              <Switch
                checked={s.enabled}
                disabled={busy === s.id}
                onCheckedChange={(enabled) =>
                  call(s.id, `/api/admin/groupes/programmes/${s.id}`, { method: "PATCH", body: JSON.stringify({ enabled }) }, "Mise à jour impossible.")
                }
                aria-label="Activer le programme"
              />
              <Button
                variant="ghost"
                size="icon"
                disabled={busy === s.id}
                aria-label="Supprimer le programme"
                onClick={() => {
                  if (confirm(`Supprimer « ${s.post.title} » ?`)) {
                    call(s.id, `/api/admin/groupes/programmes/${s.id}`, { method: "DELETE" }, "Suppression impossible.");
                  }
                }}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
