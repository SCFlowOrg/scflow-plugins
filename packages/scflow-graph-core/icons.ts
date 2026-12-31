/**
 * The flow domains of the curated graph icons (module.yaml `graph_icon`), so a
 * selector can offer the icons of one domain first. An icon may belong to
 * several domains (a person is a customer or a technician). Presentation only.
 */
import manifest from "./module.yaml";

export const ICON_DOMAINS = ["physical", "information", "financial", "service"] as const;
export type IconDomain = (typeof ICON_DOMAINS)[number];

export const ICONS_BY_DOMAIN: Record<IconDomain, readonly string[]> = {
  physical: ["person", "users", "factory", "warehouse", "store", "building", "truck", "ship", "airplane", "train", "forklift", "bike", "package", "boxes", "container", "shoppingCart", "shoppingBag", "anchor", "fuel", "drop"],
  information: ["database", "server", "cloud", "chip", "cpu", "document", "fileText", "globe", "barcode"],
  financial: ["money", "banknote", "wallet", "landmark", "receipt"],
  service: ["person", "users", "gear", "handshake", "shieldCheck", "clipboard", "flask", "microscope"],
};

/** The icon of a route type that chose none, by domain; "physical" wins over the others. */
const ROUTE_ICONS: Record<IconDomain, string> = { physical: "truck", information: "server", financial: "banknote", service: "handshake" };

/** The icon of a route type: the one chosen on its look, else the one of its domains. */
export function routeTypeIcon(type: { domains?: unknown; graph?: unknown } | undefined): string {
  const chosen = (type?.graph as { icon?: unknown } | undefined)?.icon;
  if (typeof chosen === "string" && chosen) return chosen;
  const domains = Array.isArray(type?.domains) ? type.domains : [];
  const domain = ICON_DOMAINS.find((entry) => domains.includes(entry));
  return domain ? ROUTE_ICONS[domain] : "";
}

/** Every value of the `graph_icon` enum, "" (no icon) included. */
export const GRAPH_ICONS: readonly string[] = (
  (manifest as { scalar_types: { name: string; enum?: string[] }[] }).scalar_types.find((t) => t.name === "graph_icon")?.enum ?? []
);

/** Icons of the enum in no domain, shown under "Other". */
export function otherIcons(): string[] {
  const inDomain = new Set(Object.values(ICONS_BY_DOMAIN).flat());
  return GRAPH_ICONS.filter((icon) => icon !== "" && !inDomain.has(icon));
}
