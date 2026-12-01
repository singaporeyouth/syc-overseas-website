#!/usr/bin/env node
/**
 * Country Teams roster importer (V8 delivery pack format).
 *
 * Usage:
 *   node scripts/import_roster.mjs <pack-data-dir>
 *
 * Reads countries_import.csv / members_import.csv / review_only.json from the official
 * delivery pack, applies the publication rules from data/README_数据导入.md, writes
 * src/content/v8/roster.json, and prints the team data import report:
 *   confirmed countries, countries with a published team, published members,
 *   and the number of records rejected for missing approval / consent / name / role.
 *
 * Rules enforced (no inference, no invention):
 *  - country: approvedNetwork === true, valid ISO-3166-1 alpha-2, valid regionId
 *  - member:  approved === true && consentToPublish === true,
 *             non-empty nameEn and roleEn, countryId present in the approved country set
 *  - legacy isDemo / sample_unverified records are never imported
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REGIONS = new Set([
  'asia',
  'europe',
  'africa',
  'north-america',
  'south-america',
  'middle-east',
  'oceania',
]);

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packData = process.argv[2];
if (!packData) {
  console.error('Usage: node scripts/import_roster.mjs <pack-data-dir>');
  process.exit(1);
}

function parseCsv(text) {
  const clean = text.replace(/^\uFEFF/, '');
  const rows = [];
  let field = '';
  let row = [];
  let quoted = false;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') field += ch;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim());
  return rows
    .slice(1)
    .filter((cells) => cells.some((cell) => String(cell).trim() !== ''))
    .map((cells) => Object.fromEntries(header.map((key, index) => [key, String(cells[index] ?? '').trim()])));
}

const truthy = (value) => String(value).toLowerCase() === 'true';

const countriesPath = resolve(packData, 'countries_import.csv');
const membersPath = resolve(packData, 'members_import.csv');
const reviewPath = resolve(packData, 'review_only.json');

const countryRows = existsSync(countriesPath) ? parseCsv(readFileSync(countriesPath, 'utf8')) : [];
const memberRows = existsSync(membersPath) ? parseCsv(readFileSync(membersPath, 'utf8')) : [];
const review = existsSync(reviewPath) ? JSON.parse(readFileSync(reviewPath, 'utf8')) : {};

const countryRejects = { notApproved: 0, invalidIso: 0, invalidRegion: 0 };
const countries = [];
for (const row of countryRows) {
  if (!truthy(row.approvedNetwork)) {
    countryRejects.notApproved += 1;
    continue;
  }
  if (!/^[A-Za-z]{2}$/.test(row.iso2 || '')) {
    countryRejects.invalidIso += 1;
    continue;
  }
  if (!REGIONS.has(row.regionId)) {
    countryRejects.invalidRegion += 1;
    continue;
  }
  countries.push({
    countryId: row.countryId,
    iso2: row.iso2.toUpperCase(),
    nameEn: row.nameEn,
    nameZh: row.nameZh,
    regionId: row.regionId,
    lat: Number(row.lat) || 0,
    lon: Number(row.lon) || 0,
    networkNoteEn: row.networkNoteEn,
    networkNoteZh: row.networkNoteZh,
    approvedNetwork: true,
    featured: truthy(row.featured),
    displayOrder: Number(row.displayOrder) || 999,
    evidenceRef: row.evidenceRef,
    reviewedAt: row.reviewedAt,
  });
}

const approvedCountryIds = new Set(countries.map((c) => c.countryId));
const memberRejects = { notApproved: 0, noConsent: 0, missingNameOrRole: 0, unknownCountry: 0, duplicate: 0 };
const seen = new Set();
const members = [];
for (const row of memberRows) {
  if (!truthy(row.approved)) {
    memberRejects.notApproved += 1;
    continue;
  }
  if (!truthy(row.consentToPublish)) {
    memberRejects.noConsent += 1;
    continue;
  }
  if (!row.nameEn || !row.roleEn) {
    memberRejects.missingNameOrRole += 1;
    continue;
  }
  if (!approvedCountryIds.has(row.countryId)) {
    memberRejects.unknownCountry += 1;
    continue;
  }
  if (seen.has(row.memberId)) {
    memberRejects.duplicate += 1;
    continue;
  }
  seen.add(row.memberId);
  members.push({
    memberId: row.memberId,
    countryId: row.countryId,
    nameEn: row.nameEn,
    nameZh: row.nameZh,
    roleEn: row.roleEn,
    roleZh: row.roleZh,
    approved: true,
    consentToPublish: true,
    displayOrder: Number(row.displayOrder) || 999,
    evidenceRef: row.evidenceRef,
    reviewedAt: row.reviewedAt,
  });
}

const roster = {
  schemaVersion: '1.0',
  productionRule:
    'Country entries require approvedNetwork=true; members require approved=true, consentToPublish=true, nonempty nameEn and roleEn (or approved primary display name/role), countryId matching a published country. Exclude all legacy demo records until explicitly reviewed. Do not infer nationality or government appointment. Country count and team count are independent.',
  countries,
  members,
};

const target = resolve(root, 'src/content/v8/roster.json');
writeFileSync(target, `${JSON.stringify(roster, null, 2)}\n`, 'utf8');

const teams = new Set(members.map((m) => m.countryId));
const reviewNames = (review.names ?? review.members ?? []).length;
const reviewHonours = (review.honours ?? review.approvedRecognition ?? []).length;

console.log('Country Teams roster import report');
console.log('-----------------------------------');
console.log(`pack data dir                 : ${packData}`);
console.log(`country rows read             : ${countryRows.length}`);
console.log(`confirmed countries (published): ${countries.length}`);
console.log(`rejected country rows         : ${JSON.stringify(countryRejects)}`);
console.log(`member rows read              : ${memberRows.length}`);
console.log(`published members             : ${members.length}`);
console.log(`countries with published team : ${teams.size}`);
console.log(`rejected member rows          : ${JSON.stringify(memberRejects)}`);
console.log(`review-only names not published: ${reviewNames}`);
console.log(`review-only honours not shown  : ${reviewHonours}`);
console.log(`written                       : ${target}`);
