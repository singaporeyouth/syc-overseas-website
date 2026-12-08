/**
 * V15 client behaviour: language switch, mobile navigation, network map panel, country/team
 * directory filters, Youth & AI area switcher, editorial case filter and the contact draft form.
 * Everything is progressive enhancement over server-rendered markup with no external dependency.
 */
import {
  countryCardHtml,
  teamCardHtml,
  pagerHtml,
  directoryCountHtml,
} from '../lib/v15-cards';

export {};

const ROUTES: Record<string, string> = {
  home: '/',
  about: '/about/',
  network: '/network/',
  teams: '/people/',
  ai: '/ai/',
  work: '/impact/',
  partners: '/partnerships/',
  contact: '/contact/',
};

function readJson<T>(id: string): T | null {
  const node = document.getElementById(id);
  if (!node) return null;
  try {
    return JSON.parse(node.textContent || '{}') as T;
  } catch {
    return null;
  }
}

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(template: string, values: Record<string, string | number>): string {
  return String(template ?? '').replace(/\{(\w+)\}/g, (_m, key: string) =>
    key in values ? String(values[key]) : `{${key}}`,
  );
}

/* ------------------------------------------------------------------ navigation */

function initLocale(): void {
  const select = document.getElementById('v15-locale') as HTMLSelectElement | null;
  if (!select) return;
  select.addEventListener('change', () => {
    const page = select.dataset.page || 'home';
    const route = ROUTES[page] || '/';
    const lang = select.value;
    const hash = window.location.hash || '';
    window.location.href = lang === 'en' ? `${route}${hash}` : `/${lang}${route}${hash}`;
  });
}

function initMenu(): void {
  const button = document.getElementById('v15-menu');
  const nav = document.getElementById('v15-mobile-nav');
  if (!button || !nav) return;
  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') === 'true';
    button.setAttribute('aria-expanded', open ? 'false' : 'true');
    nav.classList.toggle('open', !open);
  });
}

/* ------------------------------------------------------------------ network map */

interface MapRow {
  iso2: string;
  name: string;
  region: string;
  members: { name: string; role: string }[];
  teamHref: string;
  enquireHref: string;
}

interface MapStrings {
  selectedCountry: string;
  countryTeamPending: string;
  viewTeam: string;
  enquireCountry: string;
  publishedTeam: string;
}

interface MapData {
  initial: string;
  rows: MapRow[];
  strings: MapStrings;
}

interface MapApi {
  show: (iso2: string) => void;
  setVisible: (visible: string[] | null) => void;
}

declare global {
  interface Window {
    __v15Map?: MapApi;
  }
}

function initMap(): void {
  const data = readJson<MapData>('v15-map-data');
  if (!data) return;
  const panel = document.getElementById('countryDetail');
  const map = document.querySelector('[data-v15-map]');
  if (!panel || !map) return;

  const byCode = new Map(data.rows.map((row) => [row.iso2, row]));
  const pins = Array.from(map.querySelectorAll<HTMLButtonElement>('.pin'));

  const show = (iso2: string): void => {
    const row = byCode.get(iso2);
    if (!row) return;
    const members = row.members.length
      ? `<p class="small">${esc(data.strings.publishedTeam)}</p>${row.members
          .map((member) => `<div class="member"><div><strong>${esc(member.name)}</strong><small>${esc(member.role)}</small></div></div>`)
          .join('')}`
      : `<p>${esc(data.strings.countryTeamPending)}</p>`;
    panel.innerHTML = `
      <span class="overline">${esc(data.strings.selectedCountry)}</span>
      <h3>${esc(row.name)}</h3>
      <small>${esc(row.region)}</small>
      <div class="memberlist">${members}</div>
      <a class="textlink" href="${esc(row.teamHref)}">${esc(data.strings.viewTeam)}</a>
      <a class="textlink" href="${esc(row.enquireHref)}">${esc(data.strings.enquireCountry)}</a>
    `;
    pins.forEach((pin) => pin.classList.toggle('active', pin.dataset.country === iso2));
  };

  pins.forEach((pin) => {
    pin.addEventListener('click', () => show(pin.dataset.country || ''));
  });

  const setVisible = (visible: string[] | null): void => {
    pins.forEach((pin) => {
      const keep = !visible || visible.includes(pin.dataset.country || '');
      pin.classList.toggle('hidden', !keep);
    });
  };

  window.__v15Map = { show, setVisible };
  show(data.initial);
}

/* ------------------------------------------------------------------ directory */

interface DirectoryRow {
  iso2: string;
  name: string;
  nameEn?: string;
  regionId: string;
  region: string;
  members: { name: string; role: string }[];
}

interface DirectoryData {
  team: boolean;
  pageSize: number;
  rows: DirectoryRow[];
  strings: Record<string, string>;
}

function initDirectory(): void {
  const data = readJson<DirectoryData>('v15-directory-data');
  if (!data) return;
  const input = document.getElementById('search') as HTMLInputElement | null;
  const region = document.getElementById('region') as HTMLSelectElement | null;
  const clear = document.getElementById('clear');
  const grid = document.getElementById('directory');
  const count = document.getElementById('count');
  const pager = document.getElementById('pager');
  if (!input || !region || !grid || !pager) return;

  const s = data.strings;
  const params = new URLSearchParams(window.location.search);
  const prefill = params.get('country');
  if (prefill) {
    const match = data.rows.find(
      (row) =>
        row.iso2.toUpperCase() === prefill.toUpperCase() ||
        (row.nameEn || '').toLowerCase() === prefill.toLowerCase(),
    );
    if (match) input.value = data.team ? match.nameEn || match.name : match.name;
  }

  let page = 1;

  const filtered = (): DirectoryRow[] => {
    const query = input.value.toLocaleLowerCase().trim();
    const selectedRegion = region.value;
    return data.rows.filter((row) => {
      if (selectedRegion && row.regionId !== selectedRegion) return false;
      if (!query) return true;
      const haystack = [row.name, row.nameEn || '', row.iso2, row.region, ...row.members.flatMap((m) => [m.name, m.role])]
        .join(' ')
        .toLocaleLowerCase();
      return haystack.includes(query);
    });
  };

  const draw = (): void => {
    const rows = filtered();
    const pages = Math.max(1, Math.ceil(rows.length / data.pageSize));
    page = Math.min(page, pages);
    const slice = rows.slice((page - 1) * data.pageSize, page * data.pageSize);

    if (count) {
      count.textContent = directoryCountHtml(s, { team: data.team, shown: slice.length, total: rows.length });
    }

    grid.innerHTML = slice.length
      ? slice
          .map((row) =>
            data.team
              ? teamCardHtml(row, s, ROUTES.contact || '/contact/')
              : countryCardHtml(row, s, ROUTES.teams || '/people/'),
          )
          .join('')
      : `<div class="empty"><p>${esc(s.emptySearch || '')}</p></div>`;

    pager.innerHTML = pagerHtml(page, pages, s);

    pager.querySelectorAll<HTMLButtonElement>('[data-page]').forEach((button) => {
      button.addEventListener('click', () => {
        page = Number(button.dataset.page);
        draw();
        grid.scrollIntoView({ block: 'start' });
      });
    });

    if (window.__v15Map) {
      window.__v15Map.setVisible(rows.map((row) => row.iso2));
      if (!data.team) {
        const next = rows.some((row) => row.iso2 === grid.dataset.selected) ? String(grid.dataset.selected) : rows[0]?.iso2;
        if (next) window.__v15Map.show(next);
      }
    }

    grid.querySelectorAll<HTMLButtonElement>('[data-select]').forEach((button) => {
      button.addEventListener('click', () => {
        const code = button.dataset.select || '';
        grid.dataset.selected = code;
        window.__v15Map?.show(code);
        document.querySelector('.map-layout')?.scrollIntoView({ block: 'start' });
      });
    });
  };

  input.addEventListener('input', () => {
    page = 1;
    draw();
  });
  region.addEventListener('change', () => {
    page = 1;
    draw();
  });
  clear?.addEventListener('click', () => {
    input.value = '';
    region.value = '';
    page = 1;
    draw();
  });

  draw();
}

/* ------------------------------------------------------------------ youth & AI */

interface AiArea {
  title: string;
  body: string;
  topics: string[];
  cta: { label: string; href: string; external?: boolean } | null;
}

function initAi(): void {
  const data = readJson<{ areas: AiArea[] }>('v15-ai-data');
  const detail = document.getElementById('aiDetail');
  if (!data || !detail) return;
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.ai-button'));

  const show = (index: number): void => {
    const area = data.areas[index];
    if (!area) return;
    buttons.forEach((button) => {
      const active = Number(button.dataset.area) === index;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    detail.innerHTML = `
      <span class="number">${String(index + 1).padStart(2, '0')} / ${String(data.areas.length).padStart(2, '0')}</span>
      <h3>${esc(area.title)}</h3>
      <p>${esc(area.body)}</p>
      <div class="topics">${area.topics.map((topic) => `<span class="topic">${esc(topic)}</span>`).join('')}</div>
      ${area.cta ? `<a class="textlink" href="${esc(area.cta.href)}"${area.cta.external ? ' target="_blank" rel="noopener"' : ''}>${esc(area.cta.label)}</a>` : ''}
    `;
  };

  buttons.forEach((button) => {
    button.addEventListener('click', () => show(Number(button.dataset.area)));
  });
  show(0);
}

/* ------------------------------------------------------------------ work cases */

interface CaseRow {
  id: string;
  kind: string;
  title: string;
  summary: string;
  location: string;
  statusLabel: string;
  context: string;
  role: string;
  next: string;
  sourceUrl: string;
  sourceLabel?: string;
  art: string;
}

interface CaseStrings {
  caption: string;
  readMore: string;
  context: string;
  role: string;
  next: string;
  source: string;
}

function initCases(): void {
  const data = readJson<{ rows: CaseRow[]; strings: CaseStrings }>('v15-cases-data');
  const results = document.getElementById('caseResults');
  if (!data || !results) return;
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-case]'));

  const figure = (row: CaseRow): string => `
    <figure class="story-image">
      <img src="${esc(row.art)}" alt="${esc(data.strings.caption)}" loading="lazy" />
      <figcaption class="photo-credit">${esc(data.strings.caption)}</figcaption>
    </figure>`;

  const body = (row: CaseRow, expanded: boolean): string => `
    <div class="story-body">
      <div class="story-meta"><span>${esc(row.location)}</span>${row.statusLabel ? `<span>· ${esc(row.statusLabel)}</span>` : ''}</div>
      <h3>${esc(row.title)}</h3>
      <p>${esc(row.summary)}</p>
      ${
        expanded
          ? `<details><summary>${esc(data.strings.readMore)}</summary>
             <p><strong>${esc(data.strings.context)}</strong><br />${esc(row.context)}</p>
             <p><strong>${esc(data.strings.role)}</strong><br />${esc(row.role)}</p>
             <p><strong>${esc(data.strings.next)}</strong><br />${esc(row.next)}</p>
             ${row.sourceUrl ? `<a class="textlink" href="${esc(row.sourceUrl)}" target="_blank" rel="noopener">${esc(row.sourceLabel || data.strings.source)}</a>` : ''}
           </details>`
          : `<a class="textlink" href="${ROUTES.work}#${esc(row.id)}">${esc(data.strings.readMore)}</a>`
      }
    </div>`;

  const draw = (id: string): void => {
    buttons.forEach((button) => {
      const active = button.dataset.case === id;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const rows = data.rows.filter((row) => id === 'all' || row.id === id);
    if (!rows.length) {
      results.innerHTML = '';
      return;
    }
    if (rows.length === data.rows.length && rows.length > 1) {
      results.innerHTML = `
        <article class="featurestory work-feature" id="${esc(rows[0].id)}">${figure(rows[0])}${body(rows[0], true)}</article>
        <div class="case-list">${rows
          .slice(1)
          .map((row) => `<article class="featurestory" id="${esc(row.id)}">${figure(row)}${body(row, true)}</article>`)
          .join('')}</div>`;
    } else {
      results.innerHTML = `<div class="case-list">${rows
        .map((row) => `<article class="featurestory" id="${esc(row.id)}">${figure(row)}${body(row, true)}</article>`)
        .join('')}</div>`;
    }
  };

  buttons.forEach((button) => {
    button.addEventListener('click', () => draw(button.dataset.case || 'all'));
  });
  draw('all');
}

/* ------------------------------------------------------------------ contact */

interface ContactData {
  strings: ContactStrings;
  areas: Record<string, string>;
}

interface ContactStrings {
  topic: string;
  general: string;
  partnership: string;
  to: string;
  name: string;
  organisation: string;
  email: string;
  subject: string;
  message: string;
  openDraft: string;
  copyDraft: string;
  copyEmail: string;
  note: string;
  privacyNote: string;
  copySuccess: string;
  copyEmailSuccess: string;
  copyError: string;
  required: string;
  invalidEmail: string;
  subjectGeneral: string;
  subjectPartnership: string;
  countrySubject: string;
  subjectArea: string;
  subjectAreaGeneral: string;
  generalRoute: string;
  partnershipRoute: string;
  draftText: string;
}

function initForm(): void {
  const data = readJson<ContactData>('v15-contact-data');
  const form = document.getElementById('contactForm') as HTMLFormElement | null;
  if (!data || !form) return;
  const c = data.strings;
  const params = new URLSearchParams(window.location.search);

  const topic = form.querySelector('#topic') as HTMLSelectElement;
  const recipient = form.querySelector('#recipient') as HTMLElement;
  const name = form.querySelector('#name') as HTMLInputElement;
  const organisation = form.querySelector('#organisation') as HTMLInputElement;
  const email = form.querySelector('#email') as HTMLInputElement;
  const subject = form.querySelector('#subject') as HTMLInputElement;
  const message = form.querySelector('#message') as HTMLTextAreaElement;
  const status = form.querySelector('#formStatus') as HTMLElement;
  const plain = form.querySelector('#plainDraft') as HTMLElement;

  const areaId = params.get('area');
  const country = params.get('country');

  if (params.get('topic') === 'partnership') topic.value = 'partnership';

  const recipientFor = (): string =>
    topic.value === 'partnership' ? c.partnershipRoute : c.generalRoute;

  const update = (): void => {
    recipient.textContent = `${c.to}: ${recipientFor()}`;
    const areaLabel = areaId ? areaLabelOf(areaId) : '';
    if (topic.value === 'partnership') {
      subject.value = areaLabel ? fmt(c.subjectArea, { area: areaLabel }) : c.subjectPartnership;
    } else if (areaLabel) {
      subject.value = fmt(c.subjectAreaGeneral, { area: areaLabel });
    } else if (country) {
      subject.value = fmt(c.countrySubject, { country });
    } else {
      subject.value = c.subjectGeneral;
    }
  };

  const areaLabelOf = (id: string): string => (data.areas && data.areas[id]) || id;

  topic.addEventListener('change', update);
  update();

  const draft = (): string =>
    [
      `${c.subject}: ${subject.value}`,
      '',
      `${c.name}: ${name.value}`,
      organisation.value ? `${c.organisation}: ${organisation.value}` : '',
      email.value ? `${c.email}: ${email.value}` : '',
      '',
      message.value,
    ]
      .filter((line) => line !== '')
      .join('\n');

  const validate = (): boolean => {
    status.textContent = '';
    if (!name.value.trim()) {
      status.textContent = c.required;
      name.focus();
      return false;
    }
    if (!message.value.trim()) {
      status.textContent = c.required;
      message.focus();
      return false;
    }
    if (email.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
      status.textContent = c.invalidEmail;
      email.focus();
      return false;
    }
    return true;
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validate()) return;
    const href = `mailto:${recipientFor()}?subject=${encodeURIComponent(subject.value)}&body=${encodeURIComponent(draft())}`;
    window.location.href = href;
  });

  form.querySelector('#copyDraft')?.addEventListener('click', async () => {
    if (!validate()) return;
    try {
      await navigator.clipboard.writeText(draft());
      status.textContent = c.copySuccess;
      plain.textContent = draft();
      plain.classList.remove('hidden');
    } catch {
      plain.textContent = draft();
      plain.classList.remove('hidden');
      status.textContent = c.copyError;
    }
  });
}

function boot(): void {
  initLocale();
  initMenu();
  initMap();
  initDirectory();
  initAi();
  initCases();
  initForm();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
