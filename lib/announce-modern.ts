/** Annonce « Moderne » : un message Discord en Components V2, sans bouton. */

export const COMPONENTS_V2_FLAG = 32768;

// Types de composants Discord
const TEXT: number = 10;
const GALLERY: number = 12;
const SEPARATOR: number = 14;
const CONTAINER: number = 17;

const MAX_TEXT = 4000;
const DEFAULT_COLOR = "393a41";

export interface ModernInput {
  title?: string;
  description?: string;
  color?: string;
  footer?: string;
  imageUrl?: string;
}

interface Component {
  type: number;
  content?: string;
  spacing?: number;
  accent_color?: number | null;
  items?: { media: { url: string } }[];
  components?: Component[];
}

/** Une ligne contenant seulement « --- » sépare deux sections. */
export function splitSections(description: string): string[] {
  return description
    .split(/^[ \t]*---[ \t]*$/m)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function buildModern(input: ModernInput): { components: Component[] } | { error: string } {
  const title = input.title?.trim() ?? "";
  const footer = input.footer?.trim() ?? "";
  const imageUrl = input.imageUrl?.trim() ?? "";
  const sections = splitSections(input.description ?? "");

  if (!title && !sections.length && !imageUrl) {
    return { error: "Le message doit avoir au moins un titre, un texte ou une image" };
  }
  if (imageUrl && !/^https?:\/\/\S+$/.test(imageUrl)) {
    return { error: "L'adresse de l'image doit commencer par https://" };
  }

  const children: Component[] = [];
  const separator = () => children.push({ type: SEPARATOR, spacing: 1 });
  const text = (content: string) => children.push({ type: TEXT, content });

  if (imageUrl) children.push({ type: GALLERY, items: [{ media: { url: imageUrl } }] });
  if (title) text(`## ${title}`);
  sections.forEach((section, i) => {
    if (i > 0 || title) separator();
    text(section);
  });
  if (footer) text(`-# ${footer}`);

  const length = children.reduce((total, c) => total + (c.content?.length ?? 0), 0);
  if (length > MAX_TEXT) {
    return { error: `Texte trop long : ${length} caractères, Discord en accepte ${MAX_TEXT}` };
  }

  const color = parseInt((input.color || DEFAULT_COLOR).replace("#", ""), 16);
  return {
    components: [
      {
        type: CONTAINER,
        accent_color: Number.isNaN(color) ? parseInt(DEFAULT_COLOR, 16) : color,
        components: children,
      },
    ],
  };
}

/**
 * Relit un message Moderne pour pré-remplir le formulaire. Renvoie null si le
 * message contient autre chose (boutons, vignette…) : le réenregistrer
 * supprimerait ces éléments.
 */
export function parseModern(components: unknown): Required<ModernInput> | null {
  const root = components as Component[] | undefined;
  if (root?.length !== 1 || root[0].type !== CONTAINER) return null;

  const children = [...(root[0].components ?? [])];
  let imageUrl = "";
  let title = "";
  let footer = "";

  if (children[0]?.type === GALLERY) {
    const items = children.shift()?.items ?? [];
    if (items.length !== 1) return null;
    imageUrl = items[0].media.url;
  }
  if (children[0]?.type === TEXT && /^## [^\n]*$/.test(children[0].content ?? "")) {
    title = children.shift()!.content!.slice(3);
    if (children[0]?.type === SEPARATOR) children.shift();
  }
  const last = children[children.length - 1];
  if (last?.type === TEXT && /^-# [^\n]*$/.test(last.content ?? "")) {
    footer = children.pop()!.content!.slice(3);
  }
  if (children.some((c) => c.type !== TEXT && c.type !== SEPARATOR)) return null;

  const color = root[0].accent_color;
  return {
    imageUrl,
    title,
    footer,
    color: color != null ? color.toString(16).padStart(6, "0") : DEFAULT_COLOR,
    description: children.map((c) => (c.type === SEPARATOR ? "---" : c.content)).join("\n"),
  };
}
