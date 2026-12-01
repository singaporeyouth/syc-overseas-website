/**
 * V8 content runtime.
 *
 * Content source of truth: src/content/v8/en.json + zh.json, copied verbatim from the
 * official delivery pack (SYC_V8_Content_Pack/content). Nothing in this file rewrites,
 * expands or invents editorial copy — it only resolves data, filters publication states
 * and localises in-site links.
 *
 * Roster policy (pack rules, data/README_数据导入.md):
 *  - countries: publishStatus === 'published' && networkStatus === 'connected'
 *  - members:   isDemo === false && verificationStatus !== 'sample_unverified'
 *               && publishStatus === 'published' && namePublic !== false
 *               && non-empty name + role
 *  Legacy demo records (108 entries, all isDemo=true) never reach production output.
 */
import enContent from '../content/v8/en.json';
import zhContent from '../content/v8/zh.json';
import countriesRaw from '../content/countries.json';
import peopleRaw from '../content/people.json';
import rosterRaw from '../content/v8/roster.json';
import { localizePath } from '../config/site';
import type { Lang } from '../i18n/ui';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type V8Any = any;

export interface V8Content {
  version: string;
  authoredAt: string;
  locales: string[];
  shared: V8Any;
  pages: Record<string, V8Any>;
  datasets: V8Any;
}

export type V8Lang = 'en' | 'zh';

const CONTENT: Record<V8Lang, V8Content> = {
  en: enContent as unknown as V8Content,
  zh: zhContent as unknown as V8Content,
};

export function isV8Lang(lang: Lang): lang is V8Lang {
  return lang === 'en' || lang === 'zh';
}

export function getV8(lang: V8Lang): V8Content {
  return CONTENT[lang] ?? CONTENT.en;
}

export function v8Ui(content: V8Content, key: string): string {
  const value = content.shared.ui?.[key];
  return typeof value === 'string' ? value : key;
}

export function v8Form(content: V8Content, key: string): string {
  const value = content.shared.contactForm?.[key];
  return typeof value === 'string' ? value : key;
}

export function interpolate(template: string, vars: Record<string, string | number>): string {
  return String(template).replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''));
}

/** Resolve a pack-relative link to a locale-aware production URL. */
export function v8Href(lang: V8Lang, url?: string | null): string {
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
}

/** countries.json stores broad regions; the V8 spec splits the Americas. */
const REGION_BY_ISO: Record<string, string> = {
  US: 'north-america',
  CA: 'north-america',
  MX: 'north-america',
  BR: 'south-america',
  AR: 'south-america',
  CL: 'south-america',
  CO: 'south-america',
};

const REGION_BY_LEGACY: Record<string, string> = {
  Asia: 'asia',
  Europe: 'europe',
  Africa: 'africa',
  Oceania: 'oceania',
  'Middle East': 'middle-east',
};

function regionIdOf(country: V8Any): string {
  const iso = String(country.isoCode || '').toUpperCase();
  if (REGION_BY_ISO[iso]) return REGION_BY_ISO[iso];
  return REGION_BY_LEGACY[String(country.region)] || 'asia';
}

export const networkCountries: NetworkCountry[] = (countriesRaw as V8Any[])
  .filter(
    (c) =>
      c.publishStatus === 'published' &&
      c.networkStatus === 'connected' &&
      typeof c.isoCode === 'string' &&
      c.isoCode.length === 2,
  )
  .map((c) => ({
    iso2: String(c.isoCode).toUpperCase(),
    countryId: String(c.id),
    nameEn: String(c.name || ''),
    nameZh: String(c.nameZh || c.name || ''),
    regionId: regionIdOf(c),
    lat: Number(c.lat ?? 0),
    lon: Number(c.lng ?? 0),
    sortOrder: Number(c.sortOrder ?? 999),
  }))
  .sort((a, b) => a.sortOrder - b.sortOrder || a.nameEn.localeCompare(b.nameEn));

/** Country id / ISO resolver for roster rows that reference either form. */
const COUNTRY_BY_KEY = new Map<string, NetworkCountry>();
for (const country of networkCountries) {
  COUNTRY_BY_KEY.set(country.countryId, country);
  COUNTRY_BY_KEY.set(country.iso2, country);
  COUNTRY_BY_KEY.set(country.iso2.toLowerCase(), country);
}

/**
 * Approved roster rows (src/content/v8/roster.json, official import format).
 * Only rows with approved === true, consentToPublish === true, a country that is
 * published in the network, and both a name and a role are publishable.
 */
const ROSTER_MEMBERS: PublishedMember[] = ((rosterRaw as V8Any).members ?? [])
  .filter((m: V8Any) => m && m.approved === true && m.consentToPublish === true)
  .map((m: V8Any) => {
    const country = COUNTRY_BY_KEY.get(String(m.countryId ?? '')) ?? COUNTRY_BY_KEY.get(String(m.iso2 ?? '').toUpperCase());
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
      countryId: country.countryId,
      iso2: country.iso2,
    };
  })
  .filter(Boolean) as PublishedMember[];

const PUBLISHED_MEMBERS: PublishedMember[] = (peopleRaw as V8Any[])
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
    countryId: String(p.countryId || ''),
    iso2: String(p.isoCode || '').toUpperCase(),
  }))
  .sort((a, b) => a.sortOrder - b.sortOrder) as PublishedMember[];

/** Legacy verified records + approved roster rows, de-duplicated by memberId. */
const ALL_MEMBERS: PublishedMember[] = (() => {
  const merged = new Map<string, PublishedMember>();
  for (const member of [...PUBLISHED_MEMBERS, ...ROSTER_MEMBERS]) {
    if (!merged.has(member.memberId)) merged.set(member.memberId, member);
  }
  return Array.from(merged.values()).sort((a, b) => a.sortOrder - b.sortOrder);
})();

export function membersFor(country: NetworkCountry): PublishedMember[] {
  return ALL_MEMBERS.filter(
    (m) => (m as V8Any).countryId === country.countryId || (m as V8Any).iso2 === country.iso2,
  );
}

export const publishedMemberCount = ALL_MEMBERS.length;
export const publishedTeamCount = networkCountries.filter((c) => membersFor(c).length > 0).length;

/** Approved roster rows (used by the import report). */
export const rosterMemberCount = ROSTER_MEMBERS.length;

export function countryName(country: NetworkCountry, lang: V8Lang): string {
  return lang === 'zh' ? country.nameZh : country.nameEn;
}

export function memberName(member: PublishedMember, lang: V8Lang): string {
  return lang === 'zh' ? member.nameZh : member.nameEn;
}

export function memberRole(member: PublishedMember, lang: V8Lang): string {
  return lang === 'zh' ? member.roleZh : member.roleEn;
}

export function regionLabel(content: V8Content, regionId: string): string {
  const found = (content.shared.regions as V8Any[]).find((r) => r.id === regionId);
  return found ? String(found.label) : regionId;
}

/** Regions that actually exist in the published network, in pack order. */
export function activeRegions(content: V8Content): { id: string; label: string }[] {
  const present = new Set(networkCountries.map((c) => c.regionId));
  return (content.shared.regions as V8Any[])
    .filter((r) => present.has(r.id))
    .map((r) => ({ id: String(r.id), label: String(r.label) }));
}

/** Search haystack for a country row (name / ISO / region / member names and roles). */
export function countryHaystack(country: NetworkCountry, content: V8Content): string {
  const members = membersFor(country)
    .map((m) => `${m.nameEn} ${m.nameZh} ${m.roleEn} ${m.roleZh}`)
    .join(' ');
  return `${country.iso2} ${country.nameEn} ${country.nameZh} ${regionLabel(content, country.regionId)} ${members}`
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/** Data rows for the cases / partners / platforms datasets, resolved by section. */
export function dataFor(content: V8Content, section: V8Any): V8Any[] {
  const store = (content.datasets?.[section.dataSource] ?? []) as V8Any[];
  if (Array.isArray(section.ids)) {
    return section.ids
      .map((id: string) => store.find((item) => item.id === id))
      .filter(Boolean) as V8Any[];
  }
  return store;
}

/** Pages available in the V8 pack, keyed by pack page id. */
export const V8_PAGES: Record<string, string> = {
  home: 'index',
  about: 'about',
  network: 'network',
  teams: 'people',
  ai: 'ai',
  work: 'impact',
  partners: 'partnerships',
  contact: 'contact',
};

export type _LangUnused = Lang;
