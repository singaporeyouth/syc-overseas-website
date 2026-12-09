/**
 * V17 content runtime — "Institutional editorial identity".
 *
 * Source of truth: src/content/v17/{en,zh,fr,de,ru}.json, copied verbatim from the V17
 * development pack (content/content.{lang}.json). Nothing here rewrites editorial copy;
 * it only resolves sections, localises in-site links and joins the publication policy
 * that V9 already enforces (network countries and confirmed members only).
 *
 * Publication policy carried over from V9/V10/V16:
 *  - a country appears only with networkApproved=true and states a connection, never an
 *    office, delegation or government appointment;
 *  - country teams publish only approved roster members; the 108-row fixture stays out;
 *  - partnership rows come from the pack's announced-partnership dataset only;
 *  - media is shown only through the approved media configuration (see mediaSlots).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import en from '../content/v17/en.json';
import zh from '../content/v17/zh.json';
import fr from '../content/v17/fr.json';
import de from '../content/v17/de.json';
import ru from '../content/v17/ru.json';
import { networkCountries, countryName, confirmedMembersFor } from './v9';
import { getV16, sectorFor } from './v16';

export type V17Lang = 'en' | 'zh' | 'fr' | 'de' | 'ru';
export const V17_LANGS: V17Lang[] = ['en', 'zh', 'fr', 'de', 'ru'];

export type V17PageKey =
  | 'home'
  | 'about'
  | 'network'
  | 'teams'
  | 'ai'
  | 'work'
  | 'partners'
  | 'contact';

/** The eight public routes; `work` keeps the historical `/impact/` path. */
export const V17_PAGE_ROUTES: Record<V17PageKey, string> = {
  home: '/',
  about: '/about/',
  network: '/network/',
  teams: '/people/',
  ai: '/ai/',
  work: '/impact/',
  partners: '/partnerships/',
  contact: '/contact/',
};

export const V17_PAGE_ORDER: V17PageKey[] = [
  'home',
  'about',
  'network',
  'teams',
  'ai',
  'work',
  'partners',
  'contact',
];

type Loose = any;

const PACKS: Record<V17Lang, Loose> = {
  en: en as unknown as Loose,
  zh: zh as unknown as Loose,
  fr: fr as unknown as Loose,
  de: de as unknown as Loose,
  ru: ru as unknown as Loose,
};

export function v17Pack(lang: V17Lang): Loose {
  return PACKS[lang] ?? PACKS.en;
}

/** Look a dotted path up in the locale, falling back to English. */
function resolve(pack: Loose, path: string): Loose {
  let node: Loose = pack;
  for (const part of path.split('.')) {
    if (node == null) return undefined;
    node = node[part];
  }
  return node;
}

export function t(lang: V17Lang, path: string, fallback = ''): string {
  const value = resolve(v17Pack(lang), path);
  if (typeof value === 'string' && value.trim()) return value;
  const base = resolve(PACKS.en, path);
  return typeof base === 'string' ? base : fallback;
}

export function v17shared(lang: V17Lang): Loose {
  return v17Pack(lang).shared ?? {};
}

export function v17ui(lang: V17Lang): Record<string, string> {
  return (v17shared(lang).ui ?? {}) as Record<string, string>;
}

export function v17brand(lang: V17Lang): Loose {
  return v17shared(lang).brand ?? {};
}

export function v17page(lang: V17Lang, key: V17PageKey): Loose {
  return v17Pack(lang).pages?.[key] ?? PACKS.en.pages?.[key] ?? { sections: [] };
}

export function v17section(lang: V17Lang, pageKey: V17PageKey, id: string): Loose | null {
  const sections: Loose[] = v17page(lang, pageKey).sections ?? [];
  return sections.find((s) => s.id === id) ?? null;
}

export function v17dataset(lang: V17Lang, key: string): Loose[] {
  const rows = v17Pack(lang).datasets?.[key];
  return Array.isArray(rows) ? rows : [];
}

export function v17datasetRow(lang: V17Lang, key: string, id: string): Loose | null {
  return v17dataset(lang, key).find((row) => row.id === id) ?? null;
}

/** In-site links get the locale prefix; external links, mail and hashes stay untouched. */
export function v17href(lang: V17Lang, href = ''): string {
  if (!href) return '';
  if (/^(https?:|mailto:|tel:|#)/i.test(href)) return href;
  if (lang === 'en') return href;
  return `/${lang}${href.startsWith('/') ? href : `/${href}`}`;
}

/** Absolute-ish site path for a page in a locale (used by nav, footer and banners). */
export function v17pageHref(lang: V17Lang, key: V17PageKey): string {
  return v17href(lang, V17_PAGE_ROUTES[key]);
}

export interface V17NavItem {
  id: string;
  label: string;
  href: string;
}

export function v17nav(lang: V17Lang): V17NavItem[] {
  const items: Loose[] = v17shared(lang).nav ?? [];
  return items.map((item) => ({
    id: String(item.id),
    label: String(item.label),
    href: v17href(lang, String(item.href)),
  }));
}

/** Desktop navigation keeps five areas; country teams stay reachable from Network,
 *  the mobile menu and the footer (V17 implementation spec, §2). */
export function v17desktopNav(lang: V17Lang): V17NavItem[] {
  return v17nav(lang).filter((item) => item.id !== 'teams');
}

export function v17regions(lang: V17Lang): { id: string; label: string }[] {
  const rows: Loose[] = v17shared(lang).regions ?? [];
  return rows.map((row) => ({ id: String(row.id), label: String(row.label) }));
}

export interface V17Country {
  iso2: string;
  name: string;
  regionId: string;
  regionLabel: string;
  lat: number;
  lon: number;
  members: { name: string; role: string }[];
  memberCount: number;
  searchText: string;
}

/** Published network countries, joined with the approved roster. */
export function v17Countries(lang: V17Lang): V17Country[] {
  const regions = v17regions(lang);
  return networkCountries.map((country) => {
    const members = confirmedMembersFor(country).map((member) => ({
      name: lang === 'zh' ? member.nameZh : member.nameEn,
      role: lang === 'zh' ? member.roleZh : member.roleEn,
    }));
    const regionLabel = regions.find((r) => r.id === country.regionId)?.label ?? country.regionId;
    return {
      iso2: country.iso2,
      name: countryName(country, lang),
      regionId: country.regionId,
      regionLabel,
      lat: country.lat,
      lon: country.lon,
      members,
      memberCount: members.length,
      searchText: [country.nameEn, country.nameZh, regionLabel].join(' ').toLowerCase(),
    };
  });
}

/** Proposed country collaboration pathways (never presented as existing partners). */
export function v17SectorOf(lang: V17Lang, iso2: string): { id: string; label: string } | null {
  const content = getV16(lang);
  const sector = sectorFor(content, iso2);
  if (!sector) return null;
  const type = content.types.find((item) => item.id === sector);
  return { id: sector, label: type ? type.title : sector };
}

export interface V17ClientCountry {
  iso2: string;
  name: string;
  regionId: string;
  members: { name: string; role: string }[];
  memberCount: number;
  searchText: string;
  sector: { id: string; label: string } | null;
}

/** Serialisable country payload for the client explorer (search, filters, paging). */
export function v17ClientCountries(lang: V17Lang): V17ClientCountry[] {
  return v17Countries(lang).map((country) => ({
    iso2: country.iso2,
    name: country.name,
    regionId: country.regionId,
    members: country.members,
    memberCount: country.memberCount,
    searchText: country.searchText,
    sector: v17SectorOf(lang, country.iso2),
  }));
}

export function v17metrics(lang: V17Lang): Loose[] {
  return v17dataset(lang, 'metrics');
}

/** Metrics note is rendered only where the pack supplies one. */
export function v17MetricNote(lang: V17Lang): string {
  return t(lang, 'shared.metricNote');
}

export function v17Cases(lang: V17Lang, ids?: string[]): Loose[] {
  const rows = v17dataset(lang, 'cases');
  if (!ids || !ids.length) return rows;
  return ids.map((id) => rows.find((row) => row.id === id)).filter(Boolean) as Loose[];
}

/** Read a word group that the pack keeps outside `pages` (v15 / v16 / v17 namespaces). */
export function word(lang: V17Lang, group: string, key: string): string {
  const bag = (v17Pack(lang) as Loose)[group] ?? {};
  const value = bag[key];
  if (typeof value === 'string' && value.trim()) return value;
  const base = ((PACKS.en as Loose)[group] ?? {}) as Loose;
  const fallback = base[key];
  return typeof fallback === 'string' ? fallback : key;
}

/** Story artwork is a set of original V17 SVGs, one per published case id. */
export function v17storyFile(id: string): string {
  return `/assets/v17/story-${id}.svg`;
}

/** Partnership types: the pack list already carries the six collaboration sectors. */
export function v17partTypes(lang: V17Lang): Loose[] {
  const section = v17section(lang, 'partners', 'partners-types');
  const items: Loose[] = Array.isArray(section?.items) ? [...section.items] : [];
  const required = [
    ['digital', 'sectorAI', 'sectorAIBody'],
    ['venture', 'sectorVenture', 'sectorVentureBody'],
  ];
  for (const [id, titleKey, bodyKey] of required) {
    if (items.some((item) => item.id === id)) continue;
    items.push({
      id,
      title: word(lang, 'v16', titleKey),
      body: word(lang, 'v16', bodyKey),
      cta: { label: t(lang, 'v17.leadContact'), href: `/contact/?topic=partnership&area=${id}` },
    });
  }
  return items;
}

/** Approved-media slots stay empty until a photograph is published with rights. */
export function v17mediaSlot(): null {
  return null;
}

/** Page-level SEO copy for a locale, taken verbatim from the V17 content pack. */
export function v17seo(lang: V17Lang, key: V17PageKey): { title: string; description: string } {
  const page = v17page(lang, key) as Loose;
  const seo = (page?.seo ?? {}) as Loose;
  const en = v17page('en', key) as Loose;
  const fallback = (en?.seo ?? {}) as Loose;
  return {
    title: String(seo.title ?? fallback.title ?? 'Singapore Youth Community'),
    description: String(seo.description ?? fallback.description ?? ''),
  };
}
