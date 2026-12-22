export interface ParsedGroup {
  name: string;
  url: string;
}

export interface ParsedList {
  groups: ParsedGroup[];
  invalid: string[];
}

const URL_RE = /https?:\/\/[^\s;|,]+/i;

/** Nom lisible tiré de l'adresse, quand la ligne ne contient que le lien. */
function nameFromUrl(url: string): string {
  const slug = new URL(url).pathname.split("/").filter(Boolean).pop() ?? "";
  const text = decodeURIComponent(slug).replace(/[-_.]+/g, " ").trim();
  return /^\d+$/.test(text) || !text ? "Groupe sans nom" : text;
}

/**
 * Une ligne par groupe : « Nom ; lien », « lien ; Nom », « Nom | lien », ou le lien seul.
 * Les doublons de lien dans la liste sont ignorés.
 */
export function parseGroupList(text: string): ParsedList {
  const groups: ParsedGroup[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;

    const match = line.match(URL_RE);
    if (!match) {
      invalid.push(line);
      continue;
    }
    let url: URL;
    try {
      url = new URL(match[0]);
    } catch {
      invalid.push(line);
      continue;
    }
    // Sans paramètres de suivi : le même groupe copié deux fois doit compter une fois
    url.search = "";
    url.hash = "";
    const clean = url.toString().replace(/\/$/, "");
    if (seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());

    const name = line
      .replace(match[0], "")
      .replace(/^[\s;|,\t-]+|[\s;|,\t-]+$/g, "")
      .slice(0, 120);
    groups.push({ name: name || nameFromUrl(clean), url: clean });
  }
  return { groups, invalid };
}
