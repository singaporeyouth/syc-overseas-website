/**
 * V10 content runtime (module keeps its historical v9 name to avoid a risky全量重命名).
 *
 * Content source of truth: src/content/v10/en.json + zh.json, copied verbatim from the
 * V10 delivery pack (SYC_V10_Release_Pack/content/content.{en,zh}.json). Nothing here
 * rewrites or expands editorial copy — it only resolves data, enforces the publication
 * policy and localises in-site links.
 *
 * Roster policy (V10 pack, data/approved_roster_import.README.md):
 *  - publish only status=approved + approved + consentToPublish + isDemo=false rows that
 *    carry a documented approvalRef;
 *  - a row that matches the design preview fixture additionally requires an independent
 *    identity review (independentIdentityReview=true + identityReviewRef);
 *  - the V9 108-row fixture (36 countries x 3) is design-review data and is never
 *    published; no approved member records were supplied with the V10 pack, so country
 *    cards fall back to the local-connection card;
 *  - countries publish only with networkApproved=true and mean a connection, never an
 *    office, delegation or government appointment.
 */
import enContent from '../content/v10/en.json';
import zhContent from '../content/v10/zh.json';
import frOverlay from '../content/v12/locales/fr.json';
import deOverlay from '../content/v12/locales/de.json';
import ruOverlay from '../content/v12/locales/ru.json';
import countriesRaw from '../content/v9/countries.json';
import rosterRaw from '../content/v9/roster.json';
import previewRosterRaw from '../content/v11/roster.preview.json';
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

export type V9Lang = 'en' | 'zh' | 'fr' | 'de' | 'ru';

/* ---------------------------------------------------------------- V12 locales
 * V12 adds Français / Deutsch / Русский. The three locale packs
 * (src/content/v12/locales/*.json) only carry the copy supplied in the V12
 * delivery pack (06_法德俄核心内容包.json + 07_页面级多语言文案.md). Nothing is
 * machine-authored here: the overlay merges supplied strings onto the English
 * content tree, and every key the pack does not translate stays English (the
 * documented fallback rule) — no key names are ever rendered.
 */
function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function mergeNode(target: V9Any, patch: V9Any): void {
  if (!target || typeof target !== 'object') return;
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || value === null) continue;
    const current = target[key];
    if (Array.isArray(value) && Array.isArray(current)) {
      value.forEach((child, index) => {
        if (typeof child === 'object' && child !== null && current[index] && typeof current[index] === 'object') {
          mergeNode(current[index], child);
        } else if (child !== undefined) {
          current[index] = child;
        }
      });
    } else if (
      typeof value === 'object' &&
      !Array.isArray(value) &&
      current &&
      typeof current === 'object'
    ) {
      mergeNode(current, value);
    } else {
      target[key] = value;
    }
  }
}

function applyLocaleOverlay(base: V9Content, overlay: V9Any): V9Content {
  const out = deepClone(base);
  const nav = overlay.nav ?? {};

  for (const item of out.shared.nav ?? []) {
    const label = nav[item.id];
    if (label) item.label = label;
    for (const child of item.children ?? []) {
      const childLabel =
        child.href === '/network/'
          ? nav.networkGlobal
          : child.href === '/people/'
            ? nav.networkTeams
            : child.href === '/impact/'
              ? nav.initiativesWork
              : child.href === '/ai/'
                ? nav.initiativesAi
                : null;
      if (childLabel) child.label = childLabel;
    }
  }
  if (overlay.navCta && out.shared.navCta) out.shared.navCta.label = overlay.navCta;

  for (const [pageKey, pagePatch] of Object.entries(overlay.pages ?? {})) {
    const page = out.pages[pageKey];
    if (!page) continue;
    const patch = pagePatch as V9Any;
    if (patch.seo && page.seo) {
      if (patch.seo.title) page.seo.title = patch.seo.title;
      if (patch.seo.description) page.seo.description = patch.seo.description;
    }
    for (const [sectionId, sectionPatch] of Object.entries(patch.sections ?? {})) {
      const section = (page.sections ?? []).find((item: V9Any) => item.id === sectionId);
      if (section) mergeNode(section, sectionPatch);
    }
  }
  return out;
}

const CONTENT: Record<V9Lang, V9Content> = {
  en: enContent as unknown as V9Content,
  zh: zhContent as unknown as V9Content,
  fr: applyLocaleOverlay(enContent as unknown as V9Content, frOverlay),
  de: applyLocaleOverlay(enContent as unknown as V9Content, deOverlay),
  ru: applyLocaleOverlay(enContent as unknown as V9Content, ruOverlay),
};

export const V9_LANGS: V9Lang[] = ['en', 'zh', 'fr', 'de', 'ru'];

export function isV9Lang(lang: Lang): lang is V9Lang {
  return (V9_LANGS as string[]).includes(lang);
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
  /** V11: sample profile carried only for layout review; never presented as an appointment. */
  isPreview?: boolean;
}

export const networkCountries: NetworkCountry[] = (countriesRaw as V9Any).countries
  // V10: a country row is published only with an explicit network approval; the row states a
  // connection, never an office, delegation or appointment.
  .filter((c: V9Any) => c && c.networkApproved === true)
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

/**
 * Approved roster rows (src/content/v9/roster.json, official V10 import format).
 *
 * V10 publication rule — every row must satisfy ALL of:
 *  1. status === 'approved' (or publishStatus === 'published' + approved === true);
 *  2. approved === true and consentToPublish === true;
 *  3. isDemo === false explicitly (no missing/undefined demo flag);
 *  4. a documented approvalRef;
 *  5. if the row looks like it came from the design preview fixture (demo-* id or a
 *     sample/unverified marker) it needs an independent identity review reference.
 * Anything else is dropped instead of being published.
 */
interface RosterAudit {
  publish: PublishedMember[];
  rejected: { id: string; reason: string }[];
}

export function auditRosterRows(rows: V9Any[]): RosterAudit {
  const publish: PublishedMember[] = [];
  const rejected: { id: string; reason: string }[] = [];
  const seenMemberId = new Set<string>();
  const seenPerson = new Set<string>();

  for (const m of rows) {
    const id = String(m?.memberId ?? m?.id ?? '(missing id)');
    const reject = (reason: string) => rejected.push({ id, reason });

    if (!m) {
      reject('empty row');
      continue;
    }
    if (String(m.status ?? m.publishStatus ?? '') !== 'approved' && String(m.publishStatus ?? '') !== 'published') {
      reject('status is not approved');
      continue;
    }
    if (m.approved !== true) {
      reject('approved flag missing');
      continue;
    }
    if (m.consentToPublish !== true) {
      reject('publish consent missing');
      continue;
    }
    if (m.isDemo !== false) {
      reject('demo flag missing or true');
      continue;
    }
    if (!String(m.approvalRef ?? '').trim()) {
      reject('documented approval reference missing');
      continue;
    }

    const fixtureLikely = /^demo[-_]/i.test(id) || /sample|unverified|preview/i.test(String(m.source ?? ''));
    if (fixtureLikely && !(m.independentIdentityReview === true && String(m.identityReviewRef ?? '').trim())) {
      reject('matches design preview fixture without independent identity review');
      continue;
    }

    const country =
      COUNTRY_BY_KEY.get(String(m.countryId ?? '')) ??
      COUNTRY_BY_KEY.get(String(m.iso2 ?? '').toUpperCase());
    if (!country) {
      reject('country is not a published network country');
      continue;
    }

    const nameEn = String(m.nameEn ?? m.name ?? '').trim();
    const roleEn = String(m.roleEn ?? m.role ?? m.roleZh ?? '').trim();
    if (!nameEn || !roleEn) {
      reject('name or role missing');
      continue;
    }

    const memberId = String(m.memberId ?? m.id ?? `${country.iso2}-${nameEn}`);
    const personKey = `${country.iso2}-${nameEn.toLowerCase()}`;
    if (seenMemberId.has(memberId)) {
      reject('duplicate member id');
      continue;
    }
    if (seenPerson.has(personKey)) {
      reject('duplicate person in the same country');
      continue;
    }
    seenMemberId.add(memberId);
    seenPerson.add(personKey);

    publish.push({
      memberId,
      nameEn,
      nameZh: String(m.nameZh ?? '').trim() || nameEn,
      roleEn,
      roleZh: String(m.roleZh ?? '').trim() || roleEn,
      sortOrder: Number(m.displayOrder ?? m.sortOrder ?? 999),
      iso2: country.iso2,
    });
  }

  return { publish, rejected };
}

const ROSTER_AUDIT = auditRosterRows(((rosterRaw as V9Any).members ?? []) as V9Any[]);
const ROSTER_MEMBERS: PublishedMember[] = ROSTER_AUDIT.publish.sort((a, b) => a.sortOrder - b.sortOrder);
export const rejectedRosterCount = ROSTER_AUDIT.rejected.length;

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

/** Confirmed members only: legacy verified records + approved roster + build-time demo flag. */
const CONFIRMED_MEMBERS: PublishedMember[] = (() => {
  const merged = new Map<string, PublishedMember>();
  for (const member of [...LEGACY_MEMBERS, ...ROSTER_MEMBERS, ...DEMO_MEMBERS]) {
    const key = `${member.iso2}-${member.memberId}`;
    if (!merged.has(key)) merged.set(key, member);
  }
  return Array.from(merged.values()).sort((a, b) => a.sortOrder - b.sortOrder);
})();

/**
 * V11 preview roster (src/content/v11/roster.preview.json).
 *
 * Imported from the V11 delivery pack (05_Country_Teams_演示名单.csv) so the Country Teams
 * page can show real name + role rows while the organisation confirms its roster. Every row
 * is flagged `isPreview`, is surfaced with an explicit preview/sample label in the UI and is
 * NEVER counted as a published member. A confirmed gap stays a gap: rows are only attached
 * to countries that already exist in the published network, and no name is invented for a
 * country the pack did not cover.
 */
const PREVIEW_MEMBERS: PublishedMember[] = (() => {
  const rows: PublishedMember[] = [];
  const published = new Set(networkCountries.map((c) => c.iso2));
  for (const country of ((previewRosterRaw as V9Any).countries ?? []) as V9Any[]) {
    const iso2 = String(country?.iso2 ?? '').toUpperCase();
    if (!published.has(iso2)) continue;
    for (const member of (country?.members ?? []) as V9Any[]) {
      rows.push({
        memberId: String(member.memberId ?? member.id ?? ''),
        nameEn: String(member.nameEn ?? ''),
        nameZh: String(member.nameZh || member.nameEn || ''),
        roleEn: String(member.roleEn ?? ''),
        roleZh: String(member.roleZh || member.roleEn || ''),
        sortOrder: Number(member.sortOrder ?? 999),
        iso2,
        isDemo: true,
        isPreview: true,
      });
    }
  }
  return rows;
})();

export type TeamStatus = 'confirmed' | 'preview' | 'none';

export function teamStatus(country: NetworkCountry): TeamStatus {
  if (CONFIRMED_MEMBERS.some((m) => m.iso2 === country.iso2)) return 'confirmed';
  if (PREVIEW_MEMBERS.some((m) => m.iso2 === country.iso2)) return 'preview';
  return 'none';
}

/** Confirmed members first, then preview rows; the UI labels which is which. */
const ALL_MEMBERS: PublishedMember[] = [...CONFIRMED_MEMBERS, ...PREVIEW_MEMBERS];

export function membersFor(country: NetworkCountry): PublishedMember[] {
  return ALL_MEMBERS.filter((m) => m.iso2 === country.iso2).sort((a, b) => a.sortOrder - b.sortOrder);
}

export function confirmedMembersFor(country: NetworkCountry): PublishedMember[] {
  return CONFIRMED_MEMBERS.filter((m) => m.iso2 === country.iso2);
}

export const publishedMemberCount = CONFIRMED_MEMBERS.length;
export const publishedTeamCount = networkCountries.filter(
  (c) => confirmedMembersFor(c).length > 0,
).length;

/** V11 preview-roster statistics (used for the explicit preview banner and QA reporting). */
export const previewRosterActive = PREVIEW_MEMBERS.length > 0;
export const previewMemberCount = PREVIEW_MEMBERS.length;
export const previewTeamCount = networkCountries.filter((c) => teamStatus(c) === 'preview').length;
export const previewMissingTeamCount = networkCountries.filter((c) => teamStatus(c) === 'none').length;
export const previewMissingTeamCodes = networkCountries
  .filter((c) => teamStatus(c) === 'none')
  .map((c) => c.iso2);
export const previewRosterSource = String((previewRosterRaw as V9Any).source ?? '');
export const previewRosterDisclosure = String((previewRosterRaw as V9Any).disclosure ?? '');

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
