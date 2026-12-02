/**
 * V9 content runtime.
 *
 * Content source of truth: src/content/v9/en.json + zh.json, copied verbatim from the
 * V9 delivery pack (SYC_V9_Development_Pack/content). Nothing here rewrites or expands
 * editorial copy — it only resolves data, enforces the publication policy and localises
 * in-site links.
 *
 * Roster policy (V9 pack, data/README_数据导入.md + roster.production.merge-contract.json):
 *  - merge_not_replace: never overwrite verified records with empty arrays or fixtures;
 *  - members must be approved === true, consentToPublish === true and non-demo;
 *  - the pack's 108-row demo fixture (36 countries x 3, all isDemo) is design-review data
 *    and is never published. It is only loaded when V9_DEMO_ROSTER points at the fixture
 *    file during a throw-away local build used for screenshots.
 */
import enContent from '../content/v9/en.json';
import zhContent from '../content/v9/zh.json';
import countriesRaw from '../content/v9/countries.json';
import rosterRaw from '../content/v9/roster.json';
import peopleRaw from '../content/people.json';
import { existsSync, readFileSync } from 'node:fs';
import { localizePath } from '../config/site';
import type { Lang } from '../i18n/ui';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type V9Any = any;

export interface V9Content {
  version: string;
  authoredAt: string;
  locales: string[];
  shared: V9Any;
  pages: Record<string, V9Any>;
  datasets: V9Any;
}

export type V9Lang = 'en' | 'zh';

const CONTENT: Record<V9Lang, V9Content> = {
  en: enContent as unknown as V9Content,
  zh: zhContent as unknown as V9Content,
};

export function isV9Lang(lang: Lang): lang is V9Lang {
  return lang === 'en' || lang === 'zh';
}

export function getV9(lang: V9Lang): V9Content {
  return CONTENT[lang] ?? CONTENT.en;
}

export function v9Ui(content: V9Content, key: string): string {
  const value = content.shared.ui?.[key];
  return typeof value === 'string' ? value : key;
}

export function v9Form(content: V9Content, key: string): string {
  const value = content.shared.contactForm?.[key];
  return typeof value === 'string' ? value : key;
}

export function interpolate(template: string, vars: Record<string, string | number>): string {
  return String(template).replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''));
}

/** Resolve a pack-relative link to a locale-aware production URL. */
export function v9Href(lang: V9Lang, url?: string | null): string {
  if (!url) return localizePath(lang, '');
  if (/^(https?:|mailto:|tel:)/.test(url)) return url;
  const [pathAndQuery, anchor] = url.split('#');
  const [path, query] = pathAndQuery.split('?');
  const base = localizePath(lang, path.replace(/^\/+|\/+$/g, ''));
  const withQuery = query ? `${base}?${query}` : base;
  return anchor ? `${withQuery}#${anchor}` : withQuery;
}

export function isExternal(url?: string | null): boolean {
  return !!url && /^https?:/.test(url);
}

/* ------------------------------------------------------------------ roster data */

export interface NetworkCountry {
  iso2: string;
  countryId: string;
  nameEn: string;
  nameZh: string;
  regionId: string;
  lat: number;
  lon: number;
  sortOrder: number;
}

export interface PublishedMember {
  memberId: string;
  nameEn: string;
  nameZh: string;
  roleEn: string;
  roleZh: string;
  sortOrder: number;
  iso2: string;
  isDemo?: boolean;
}

export const networkCountries: NetworkCountry[] = (countriesRaw as V9Any).countries
  .map((c: V9Any) => ({
    iso2: String(c.iso2).toUpperCase(),
    countryId: String(c.countryId),
    nameEn: String(c.nameEn || ''),
    nameZh: String(c.nameZh || c.nameEn || ''),
    regionId: String(c.regionId || 'asia'),
    lat: Number(c.lat ?? 0),
    lon: Number(c.lon ?? 0),
    sortOrder: Number(c.sortOrder ?? 999),
  }))
  .sort((a: NetworkCountry, b: NetworkCountry) => a.sortOrder - b.sortOrder || a.nameEn.localeCompare(b.nameEn));

const COUNTRY_BY_KEY = new Map<string, NetworkCountry>();
for (const country of networkCountries) {
  COUNTRY_BY_KEY.set(country.countryId, country);
  COUNTRY_BY_KEY.set(country.iso2, country);
  COUNTRY_BY_KEY.set(country.iso2.toLowerCase(), country);
}

/** Approved roster rows (src/content/v9/roster.json, official import format). */
const ROSTER_MEMBERS: PublishedMember[] = ((rosterRaw as V9Any).members ?? [])
  .filter((m: V9Any) => m && m.approved === true && m.consentToPublish === true && m.isDemo !== true)
  .map((m: V9Any) => {
    const country =
      COUNTRY_BY_KEY.get(String(m.countryId ?? '')) ??
      COUNTRY_BY_KEY.get(String(m.iso2 ?? '').toUpperCase());
    if (!country) return null;
    const nameEn = String(m.nameEn ?? '').trim();
    const roleEn = String(m.roleEn ?? m.roleZh ?? '').trim();
    if (!nameEn || !roleEn) return null;
    return {
      memberId: String(m.memberId ?? `${country.iso2}-${nameEn}`),
      nameEn,
      nameZh: String(m.nameZh ?? '').trim() || nameEn,
      roleEn,
      roleZh: String(m.roleZh ?? '').trim() || roleEn,
      sortOrder: Number(m.displayOrder ?? m.sortOrder ?? 999),
      iso2: country.iso2,
    };
  })
  .filter(Boolean) as PublishedMember[];

/** Legacy verified records kept from the existing site (never demo, never unverified). */
const LEGACY_MEMBERS: PublishedMember[] = (peopleRaw as V9Any[])
  .filter((p) => {
    if (p.isDemo !== false) return false;
    if (String(p.verificationStatus || '').includes('sample')) return false;
    if (p.publishStatus !== 'published') return false;
    if (p.namePublic === false) return false;
    return !!String(p.name || '').trim() && !!String(p.role || '').trim();
  })
  .map((p) => ({
    memberId: String(p.memberId || p.id),
    nameEn: String(p.name || ''),
    nameZh: String(p.nameZh || p.name || ''),
    roleEn: String(p.role || ''),
    roleZh: String(p.roleZh || p.role || ''),
    sortOrder: Number(p.sortOrder ?? 999),
    iso2: String(p.isoCode || '').toUpperCase(),
  }));

/**
 * Design-review roster (V9_DEMO_ROSTER build flag only).
 * Loaded from the pack fixture at build time; nothing is written into the repository
 * and a normal `npm run build` never reads it.
 */
const demoFile = process.env.V9_DEMO_ROSTER || '';
const DEMO_MEMBERS: PublishedMember[] = (() => {
  if (!demoFile) return [];
  try {
    if (!existsSync(demoFile)) return [];
    const fixture = JSON.parse(readFileSync(demoFile, 'utf8'));
    const rows: PublishedMember[] = [];
    for (const country of fixture.countries ?? []) {
      for (const member of country.members ?? []) {
        rows.push({
          memberId: String(member.id),
          nameEn: String(member.nameEn || ''),
          nameZh: String(member.nameZh || member.nameEn || ''),
          roleEn: String(member.roleEn || ''),
          roleZh: String(member.roleZh || member.roleEn || ''),
          sortOrder: Number(member.sortOrder ?? 999),
          iso2: String(country.iso2).toUpperCase(),
          isDemo: true,
        });
      }
    }
    return rows;
  } catch {
    return [];
  }
})();

export const demoRosterActive = DEMO_MEMBERS.length > 0;

const ALL_MEMBERS: PublishedMember[] = (() => {
  const merged = new Map<string, PublishedMember>();
  for (const member of [...LEGACY_MEMBERS, ...ROSTER_MEMBERS, ...DEMO_MEMBERS]) {
    const key = `${member.iso2}-${member.memberId}`;
    if (!merged.has(key)) merged.set(key, member);
  }
  return Array.from(merged.values()).sort((a, b) => a.sortOrder - b.sortOrder);
})();

export function membersFor(country: NetworkCountry): PublishedMember[] {
  return ALL_MEMBERS.filter((m) => m.iso2 === country.iso2);
}

export const publishedMemberCount = ALL_MEMBERS.length;
export const publishedTeamCount = networkCountries.filter((c) => membersFor(c).length > 0).length;

export function countryName(country: NetworkCountry, lang: V9Lang): string {
  return lang === 'zh' ? country.nameZh : country.nameEn;
}

export function memberName(member: PublishedMember, lang: V9Lang): string {
  return lang === 'zh' ? member.nameZh : member.nameEn;
}

export function memberRole(member: PublishedMember, lang: V9Lang): string {
  return lang === 'zh' ? member.roleZh : member.roleEn;
}

export function regionLabel(content: V9Content, regionId: string): string {
  const found = (content.shared.regions as V9Any[]).find((r) => r.id === regionId);
  return found ? String(found.label) : regionId;
}

/** Regions that actually exist in the published network, in pack order. */
export function activeRegions(content: V9Content): { id: string; label: string }[] {
  const present = new Set(networkCountries.map((c) => c.regionId));
  return (content.shared.regions as V9Any[])
    .filter((r) => present.has(r.id))
    .map((r) => ({ id: String(r.id), label: String(r.label) }));
}

/** Search haystack for a country row (ISO / names / region / member names and roles). */
export function countryHaystack(country: NetworkCountry, content: V9Content): string {
  const members = membersFor(country)
    .map((m) => `${m.nameEn} ${m.nameZh} ${m.roleEn} ${m.roleZh}`)
    .join(' ');
  return `${country.iso2} ${country.nameEn} ${country.nameZh} ${regionLabel(content, country.regionId)} ${country.regionId} ${members}`
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/** Home roster order required by the V9 spec: SG / GB / KE / CA / AU / AE. */
export const HOME_COUNTRY_CODES = ['SG', 'GB', 'KE', 'CA', 'AU', 'AE'];

export function homeCountries(limit = 6): NetworkCountry[] {
  const picked = HOME_COUNTRY_CODES.map((code) => networkCountries.find((c) => c.iso2 === code)).filter(
    Boolean,
  ) as NetworkCountry[];
  const rest = networkCountries.filter((c) => !HOME_COUNTRY_CODES.includes(c.iso2));
  return [...picked, ...rest].slice(0, limit);
}

/** Data rows for the cases / partners / platforms datasets, resolved by section. */
export function dataFor(content: V9Content, section: V9Any): V9Any[] {
  const store = (content.datasets?.[section.dataSource] ?? []) as V9Any[];
  if (Array.isArray(section.ids)) {
    return section.ids
      .map((id: string) => store.find((item) => item.id === id))
      .filter(Boolean) as V9Any[];
  }
  return store;
}

/** Pages available in the V9 pack, keyed by pack page id. */
export const V9_PAGES: Record<string, string> = {
  home: 'index',
  about: 'about',
  network: 'network',
  teams: 'people',
  ai: 'ai',
  work: 'impact',
  partners: 'partnerships',
  contact: 'contact',
};
