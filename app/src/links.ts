import { openUrl } from "@tauri-apps/plugin-opener";
import { isTauri } from "./persist";

/** Normaliza o que a pessoa digitou: só aceita http(s); sem esquema, assume https. */
export function normalizeUrl(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function hostOf(raw: string): string {
  const u = normalizeUrl(raw);
  if (!u) return raw;
  return new URL(u).hostname.replace(/^www\./, "");
}

/** Abre no navegador padrão do sistema. */
export async function openLink(raw: string): Promise<void> {
  const url = normalizeUrl(raw);
  if (!url) return;
  if (isTauri()) await openUrl(url);
  else window.open(url, "_blank", "noopener");
}

export function formatNumber(n: number | undefined): string {
  if (n === undefined || Number.isNaN(n)) return "–";
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}
