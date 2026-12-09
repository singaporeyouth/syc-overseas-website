import en from '../content/v16/en.json';
import zh from '../content/v16/zh.json';
import fr from '../content/v16/fr.json';
import de from '../content/v16/de.json';
import ru from '../content/v16/ru.json';
import type { V15Lang } from './v15';

export interface V16Type {
  id: string;
  title: string;
  body: string;
  cta?: { label?: string; href?: string } | null;
}

export interface V16Content {
  copy: Record<string, string>;
  types: V16Type[];
  pathways: { countryId: string; sector: string }[];
}

const PACKS: Record<V15Lang, V16Content> = {
  en: en as unknown as V16Content,
  zh: zh as unknown as V16Content,
  fr: fr as unknown as V16Content,
  de: de as unknown as V16Content,
  ru: ru as unknown as V16Content,
};

export const V16_SECTOR_ORDER = ['university', 'community', 'industry', 'city', 'digital', 'venture'];

export function getV16(lang: V15Lang): V16Content {
  return PACKS[lang] ?? PACKS.en;
}

/** V16 copy helper: falls back to English when a locale string is missing. */
export function v16(content: V16Content, key: string): string {
  const value = content.copy?.[key];
  if (typeof value === 'string' && value.trim()) return value;
  const fallback = PACKS.en.copy?.[key];
  return typeof fallback === 'string' ? fallback : '';
}

export function v16Sectors(content: V16Content): V16Type[] {
  const byId = new Map(content.types.map((item) => [item.id, item]));
  return V16_SECTOR_ORDER.map((id) => byId.get(id)).filter(Boolean) as V16Type[];
}

export function sectorFor(content: V16Content, countryId: string): string | null {
  const row = content.pathways.find((p) => p.countryId.toUpperCase() === countryId.toUpperCase());
  return row ? row.sector : null;
}
