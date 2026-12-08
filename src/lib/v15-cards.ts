/**
 * Shared directory card markup for V15.
 *
 * The same functions feed two consumers so the server-rendered first page and the
 * client-side re-render after a filter change can never drift apart:
 *   - `src/components/v15/pages/Network.astro` / `Teams.astro` (first page, no-JS safe)
 *   - `src/scripts/v15-client.ts` (filtering, search and pagination)
 */

export interface V15CardMember {
  name: string;
  role: string;
}

export interface V15CardRow {
  iso2: string;
  name: string;
  nameEn?: string;
  regionId: string;
  region: string;
  members: V15CardMember[];
}

export interface V15CardStrings {
  [key: string]: string | undefined;
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export const escapeHtml = (value: unknown): string =>
  String(value ?? '').replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);

export const fillTemplate = (template: string, vars: Record<string, string | number>): string =>
  String(template ?? '').replace(/\{(\w+)\}/g, (_match, key: string) =>
    vars[key] === undefined ? '' : String(vars[key]),
  );

export const countryCardHtml = (
  row: V15CardRow,
  strings: V15CardStrings,
  teamRoute = '/people/',
): string => `
    <article class="country">
      <span class="code">${escapeHtml(row.iso2)}</span>
      <h3>${escapeHtml(row.name)}</h3>
      <small>${escapeHtml(row.region)}</small>
      <button class="clear textlink" type="button" data-select="${escapeHtml(row.iso2)}">${escapeHtml(strings.backToMap || '')}</button>
      <a class="textlink" href="${escapeHtml(`${teamRoute}?country=${row.iso2}`)}">${escapeHtml(strings.viewTeam || '')}</a>
    </article>`;

export const teamCardHtml = (
  row: V15CardRow,
  strings: V15CardStrings,
  contactRoute = '/contact/',
): string => {
  const pending = `<p class="member-pending">${escapeHtml(strings.countryTeamPending || '')}</p>`;
  const members = row.members.length
    ? row.members
        .map(
          (member, index) =>
            `<div class="member"><span class="seq">${String(index + 1).padStart(2, '0')}</span><div><strong>${escapeHtml(member.name)}</strong><small>${escapeHtml(member.role)}</small></div></div>`,
        )
        .join('')
    : pending;
  return `
      <article class="team" data-code="${escapeHtml(row.iso2)}">
        <div class="team-head">
          <span class="code">${escapeHtml(row.iso2)}</span>
          <div><h3>${escapeHtml(row.name)}</h3><small>${escapeHtml(row.region)}</small></div>
        </div>
        <div class="team-body">${members}</div>
        <div class="team-footer">
          <small>${escapeHtml(strings.networkConnection || '')}</small>
          <a class="textlink" href="${escapeHtml(`${contactRoute}?topic=general&area=country-team&country=${row.iso2}`)}">${escapeHtml(strings.enquireCountry || '')}</a>
        </div>
      </article>`;
};

export const directoryCountHtml = (
  strings: V15CardStrings,
  opts: { team: boolean; shown: number; total: number },
): string => {
  const template = opts.team ? strings.teamResult || strings.networkResult || '' : strings.networkResult || '';
  return fillTemplate(template, { count: opts.total, shown: opts.shown, total: opts.total });
};

export const pagerHtml = (
  page: number,
  pages: number,
  strings: V15CardStrings,
): string =>
  pages > 1
    ? `<button type="button" data-page="${page - 1}" ${page === 1 ? 'disabled' : ''}>← ${escapeHtml(strings.prevPage || '')}</button>
           <span>${escapeHtml(fillTemplate(strings.pageOf || '', { page, pages }))}</span>
           <button type="button" data-page="${page + 1}" ${page === pages ? 'disabled' : ''}>${escapeHtml(strings.nextPage || '')} →</button>`
    : '';

/** Renders one directory page; used for the server-rendered first page and by the client. */
export const directoryPageHtml = (
  rows: V15CardRow[],
  opts: { team: boolean; pageSize: number; page?: number; strings: V15CardStrings; teamRoute?: string; contactRoute?: string },
): { grid: string; count: string; pager: string } => {
  const page = Math.max(1, opts.page ?? 1);
  const pages = Math.max(1, Math.ceil(rows.length / opts.pageSize));
  const current = Math.min(page, pages);
  const slice = rows.slice((current - 1) * opts.pageSize, current * opts.pageSize);
  return {
    grid: slice.length
      ? slice
          .map((row) =>
            opts.team ? teamCardHtml(row, opts.strings, opts.contactRoute) : countryCardHtml(row, opts.strings, opts.teamRoute),
          )
          .join('')
      : `<div class="empty"><p>${escapeHtml(opts.strings.emptySearch || '')}</p></div>`,
    count: directoryCountHtml(opts.strings, { team: opts.team, shown: slice.length, total: rows.length }),
    pager: pagerHtml(current, pages, opts.strings),
  };
};
