"use client";

import { PageHeader, SectionTitle } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { ClipboardPaste, Loader2, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

interface Group {
  id: string;
  name: string;
  url: string;
  promoAllowed: boolean;
  minDaysBetween: number;
  notes: string | null;
  lastPostedAt: string | null;
}

type Recurrence = "WEEKLY" | "MONTHLY" | "ONCE";

const DAYS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

const todayParis = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());

const daysSince = (iso: string | null) =>
  iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000) : null;

const selectClass = "h-9 rounded-md border bg-background px-3 text-sm";

export default function NouveauPostPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [groups, setGroups] = useState<Group[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");

  const [title, setTitle] = useState("");
  const [variants, setVariants] = useState<string[]>([""]);
  const [current, setCurrent] = useState(0);

  const [recurrence, setRecurrence] = useState<Recurrence>("WEEKLY");
  const [weekday, setWeekday] = useState(2);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [onceDate, setOnceDate] = useState(todayParis());
  const [time, setTime] = useState("18:30");
  const [saving, setSaving] = useState(false);

  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importText, setImportText] = useState("");
  const [importBusy, setImportBusy] = useState(false);
  const [draft, setDraft] = useState({ name: "", url: "", promoAllowed: true, minDaysBetween: 7 });

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/groupes");
    setGroups(res.ok ? await res.json() : []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(
    () => (groups ?? []).filter((g) => g.name.toLowerCase().includes(search.trim().toLowerCase())),
    [groups, search]
  );

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const addGroup = async () => {
    const res = await fetch("/api/admin/groupes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    if (!res.ok) {
      toast({ title: "Groupe invalide", description: "Vérifie le nom et le lien complet (https://…).", variant: "destructive" });
      return;
    }
    setDraft({ name: "", url: "", promoAllowed: true, minDaysBetween: 7 });
    setAdding(false);
    await load();
  };

  const importGroups = async () => {
    setImportBusy(true);
    try {
      const res = await fetch("/api/admin/groupes/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: importText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const parts = [`${data.created} ajouté${data.created > 1 ? "s" : ""}`];
      if (data.skipped) parts.push(`${data.skipped} déjà dans ta liste`);
      if (data.invalid.length) parts.push(`${data.invalid.length} ligne${data.invalid.length > 1 ? "s" : ""} sans lien ignorée${data.invalid.length > 1 ? "s" : ""}`);
      toast({ title: "Import terminé", description: parts.join(", ") + "." });
      setImportText("");
      setImporting(false);
      await load();
    } catch (error) {
      toast({ title: "Import impossible", description: error instanceof Error && error.message ? error.message : "Réessaie.", variant: "destructive" });
    } finally {
      setImportBusy(false);
    }
  };

  const removeGroup = async (g: Group) => {
    if (!confirm(`Retirer « ${g.name} » de ta liste ?`)) return;
    await fetch(`/api/admin/groupes/${g.id}`, { method: "DELETE" });
    setSelected((prev) => {
      const next = new Set(prev);
      next.delete(g.id);
      return next;
    });
    await load();
  };

  const setVariant = (value: string) => setVariants((prev) => prev.map((v, i) => (i === current ? value : v)));

  const submit = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/groupes/programmes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || variants[0].trim().slice(0, 40),
          variants: variants.map((v) => v.trim()),
          groupIds: [...selected],
          recurrence,
          time,
          ...(recurrence === "WEEKLY" && { weekday }),
          ...(recurrence === "MONTHLY" && { dayOfMonth }),
          ...(recurrence === "ONCE" && { onceDate }),
        }),
      });
      if (!res.ok) throw new Error();
      toast({ title: "Programmé", description: "Il apparaîtra dans ta file le jour prévu." });
      router.push("/admin/groupes");
    } catch {
      toast({ title: "Erreur", description: "Impossible de programmer ce post.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const ready = variants.some((v) => v.trim()) && selected.size > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="nouveau post"
        title="Écrire et "
        titleAccent="programmer"
        description="Tu écris ton texte, tu choisis les groupes, tu fixes le rythme. Le jour dit, il apparaît dans ta file."
        actions={
          <Button disabled={!ready || saving} onClick={submit}>
            {saving && <Loader2 className="size-4 animate-spin" />} Programmer
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <section className="space-y-3 rounded-xl border bg-card p-4">
            <SectionTitle>ton post</SectionTitle>
            <div className="space-y-1.5">
              <Label htmlFor="titre">Nom (pour toi)</Label>
              <Input id="titre" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Annonce Fleetly" maxLength={120} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {variants.map((_, i) => (
                <Button key={i} size="sm" variant={i === current ? "default" : "outline"} onClick={() => setCurrent(i)}>
                  Variante {i + 1}
                </Button>
              ))}
              {variants.length < 3 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setVariants((prev) => [...prev, ""]);
                    setCurrent(variants.length);
                  }}
                >
                  <Plus className="size-4" /> Variante
                </Button>
              )}
            </div>
            <Textarea
              value={variants[current]}
              onChange={(e) => setVariant(e.target.value)}
              rows={9}
              maxLength={5000}
              placeholder="Salut à tous ! …"
            />
            <p className="text-xs text-muted-foreground">
              Avec plusieurs variantes, les groupes en reçoivent chacun une différente, pour ne pas poster le même texte partout.
            </p>
          </section>

          <section className="space-y-3 rounded-xl border bg-card p-4">
            <SectionTitle>quand ?</SectionTitle>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["WEEKLY", "Chaque semaine"],
                  ["MONTHLY", "Chaque mois"],
                  ["ONCE", "Une fois"],
                ] as const
              ).map(([value, label]) => (
                <Button key={value} size="sm" variant={recurrence === value ? "default" : "outline"} onClick={() => setRecurrence(value)}>
                  {label}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {recurrence === "WEEKLY" && (
                <select className={selectClass} value={weekday} onChange={(e) => setWeekday(Number(e.target.value))} aria-label="Jour de la semaine">
                  {DAYS.map((d, i) => (
                    <option key={d} value={i}>
                      {d}
                    </option>
                  ))}
                </select>
              )}
              {recurrence === "MONTHLY" && (
                <label className="flex items-center gap-2 text-sm">
                  Le
                  <Input type="number" min={1} max={31} className="w-20" value={dayOfMonth} onChange={(e) => setDayOfMonth(Math.min(31, Math.max(1, Number(e.target.value) || 1)))} />
                  du mois
                </label>
              )}
              {recurrence === "ONCE" && <Input type="date" className="w-44" value={onceDate} onChange={(e) => setOnceDate(e.target.value)} />}
              <Input type="time" className="w-32" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Heure" />
            </div>
            <p className="text-xs text-muted-foreground">Heure de Paris. Tu reçois un rappel par e-mail avec un lien vers ta file.</p>
          </section>
        </div>

        <section className="space-y-3 rounded-xl border bg-card p-4 lg:self-start">
          <div className="flex items-center gap-2">
            <div className="flex-1"><SectionTitle className="inline-block">groupes</SectionTitle></div>
            <span className="rounded-full bg-brand/10 px-2.5 py-1 text-xs font-bold text-brand">{selected.size} choisi{selected.size > 1 ? "s" : ""}</span>
          </div>
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un groupe…" />

          {groups === null ? (
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          ) : visible.length === 0 ? (
            <p className="text-sm text-muted-foreground">{groups.length === 0 ? "Ajoute ton premier groupe ci-dessous." : "Aucun groupe ne correspond."}</p>
          ) : (
            <div className="divide-y">
              {visible.map((g) => {
                const since = daysSince(g.lastPostedAt);
                const tooEarly = since !== null && since < g.minDaysBetween;
                return (
                  <div key={g.id} className="flex items-center gap-3 py-2.5">
                    <Checkbox checked={selected.has(g.id)} disabled={!g.promoAllowed} onCheckedChange={() => toggle(g.id)} aria-label={g.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{g.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {g.promoAllowed ? `Un post tous les ${g.minDaysBetween} j minimum` : "Promo interdite"} ·{" "}
                        {since === null ? "jamais posté" : `il y a ${since} j`}
                      </p>
                    </div>
                    {!g.promoAllowed && <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] font-bold text-red-500">Interdit</span>}
                    {g.promoAllowed && tooEarly && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-600">Trop tôt</span>}
                    <Button variant="ghost" size="icon" aria-label={`Retirer ${g.name}`} onClick={() => removeGroup(g)}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}

          {adding ? (
            <div className="space-y-3 rounded-lg border p-3">
              <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Nom du groupe" />
              <Input value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} placeholder="https://www.facebook.com/groups/…" />
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <label className="flex items-center gap-2">
                  <Switch checked={draft.promoAllowed} onCheckedChange={(promoAllowed) => setDraft({ ...draft, promoAllowed })} />
                  Promo autorisée
                </label>
                <label className="flex items-center gap-2">
                  Un post tous les
                  <Input type="number" min={0} max={365} className="w-20" value={draft.minDaysBetween} onChange={(e) => setDraft({ ...draft, minDaysBetween: Math.max(0, Number(e.target.value) || 0) })} />
                  j
                </label>
              </div>
              <div className="flex gap-2">
                <Button size="sm" disabled={!draft.name.trim() || !draft.url.trim()} onClick={addGroup}>
                  Ajouter
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
                  Annuler
                </Button>
              </div>
            </div>
          ) : importing ? (
            <div className="space-y-3 rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">
                Une ligne par groupe : « Nom ; lien », ou juste le lien. Ils sont créés avec la promo autorisée et 7 jours entre deux posts : à ajuster ensuite si le groupe a d&apos;autres règles.
              </p>
              <Textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                rows={8}
                placeholder={"Motards 44 ; https://www.facebook.com/groups/motards44\nhttps://www.facebook.com/groups/cafe-racers-france"}
              />
              <div className="flex gap-2">
                <Button size="sm" disabled={!importText.trim() || importBusy} onClick={importGroups}>
                  {importBusy && <Loader2 className="size-4 animate-spin" />} Importer
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setImporting(false)}>
                  Annuler
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
                <Plus className="size-4" /> Ajouter un groupe
              </Button>
              <Button variant="outline" size="sm" onClick={() => setImporting(true)}>
                <ClipboardPaste className="size-4" /> Importer une liste
              </Button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
