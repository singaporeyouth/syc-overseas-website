/**
 * V17 client behaviour — mirrors the reference prototype in the delivery pack:
 * rail switching, directory filtering and paging, map pins, case filters,
 * partner pathway selector, contact form drafting and header interactions.
 * No V15/V16 client code is imported or shared.
 */

type Country = {
  iso2: string;
  name: string;
  regionId: string;
  regionLabel: string;
  lat: number;
  lon: number;
  members: Array<{ name: string; role: string }>;
  memberCount: number;
  searchText: string;
};

type RailItem = {
  title: string;
  body: string;
  topics?: string[];
  cta?: { label: string; href: string } | null;
};

type Runtime = {
  lang: string;
  page: string;
  ui: Record<string, string>;
  countries: Country[];
  rails: Record<string, RailItem[]>;
  routes: Record<string, string>;
  contact?: ContactConfig;
};

type ContactConfig = {
  routes: Record<string, string>;
  areas: Record<string, string>;
  templates: Record<string, string>;
  labels: Record<string, string>;
  copy: { success?: string; error?: string };
};

const runtimeEl = document.getElementById('v17-runtime');
const runtime: Runtime = runtimeEl
  ? (JSON.parse(runtimeEl.textContent || '{}') as Runtime)
  : { lang: 'en', page: 'home', ui: {}, countries: [], rails: {}, routes: {} };

const ui = runtime.ui;
const countries = runtime.countries;

const params = new URLSearchParams(window.location.search);
const esc = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch),
  );
const fill = (template: string, values: Record<string, string | number>) =>
  String(template || '').replace(/\{(\w+)\}/g, (_m, key: string) => String(values[key] ?? ''));
const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
const byCode = (code: string) => countries.find((country) => country.iso2 === code);

/* ---------------------------------------------------------------- header */

function initHeader(): void {
  const menu = document.getElementById('menu');
  const panel = document.getElementById('mobilemenu');
  if (menu && panel) {
    menu.addEventListener('click', () => {
      const open = panel.classList.toggle('open');
      menu.setAttribute('aria-expanded', String(open));
    });
  }
  const header = document.getElementById('siteheader');
  if (header) {
    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 15);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }
  const skip = document.querySelector('.skip');
  const main = document.getElementById('maincontent');
  if (skip && main) {
    skip.addEventListener('click', (event) => {
      event.preventDefault();
      (main as HTMLElement).focus();
      (main as HTMLElement).scrollIntoView();
    });
  }
}

/* ----------------------------------------------------------------- rails */

function railItems(id: string): RailItem[] {
  const holder = document.querySelector(`[data-rail-items="${id}"]`);
  if (holder && holder.textContent) {
    try {
      return JSON.parse(holder.textContent) as RailItem[];
    } catch {
      /* fall through to runtime rails */
    }
  }
  return runtime.rails[id] ?? [];
}

function drawRail(id: string, index: number): void {
  const root = document.querySelector(`[data-rail="${id}"]`);
  const panel = document.getElementById(`${id}Detail`);
  const items = railItems(id);
  const item = items[index];
  if (!root || !panel || !item) return;

  root.querySelectorAll<HTMLButtonElement>('button[data-rail-button]').forEach((button, cursor) => {
    button.classList.toggle('active', cursor === index);
    button.setAttribute('aria-pressed', String(cursor === index));
  });

  panel.innerHTML = `
    <svg class="topicvisual" viewBox="0 0 150 150" aria-hidden="true">
      <circle cx="75" cy="75" r="55" fill="none" stroke="#0056B3" stroke-width="14"/>
      <path d="M75 0V150M0 75H150" stroke="#0056B3" stroke-width="6"/>
    </svg>
    <span class="tag">${pad(index + 1)} / ${pad(items.length)}</span>
    <h3>${esc(item.title)}</h3>
    <p class="lead">${esc(item.body)}</p>
    ${item.topics && item.topics.length ? `<ul>${item.topics.map((topic) => `<li>${esc(topic)}</li>`).join('')}</ul>` : ''}
    ${item.cta ? `<a class="action" href="${esc(item.cta.href)}">${esc(item.cta.label)}<span class="arrow" aria-hidden="true">↗</span></a>` : ''}
  `;
  panel.classList.remove('swap');
  void panel.offsetWidth;
  panel.classList.add('swap');
}

function initRails(): void {
  document.querySelectorAll<HTMLElement>('[data-rail]').forEach((root) => {
    const id = root.dataset.rail || '';
    const items = railItems(id);
    if (!items.length) return;
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-rail-button]'));
    buttons.forEach((button, index) => {
      button.addEventListener('click', () => drawRail(id, index));
      button.addEventListener('keydown', (event) => {
        const keys = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'];
        if (!keys.includes(event.key)) return;
        event.preventDefault();
        const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1;
        const next = (index + step + items.length) % items.length;
        buttons[next].focus();
        drawRail(id, next);
      });
    });
    drawRail(id, 0);
  });
}

/* ------------------------------------------------------------------ maps */

function mapDetail(code: string): void {
  const country = byCode(code);
  const panel = document.getElementById('mapDetail');
  if (!panel) return;
  document.querySelectorAll<HTMLButtonElement>('.pin').forEach((pin) => {
    const active = pin.dataset.country === code;
    pin.classList.toggle('active', active);
    pin.setAttribute('aria-pressed', String(active));
  });
  if (!country) {
    panel.innerHTML = `<h3>${esc(ui.emptySearchTitle)}</h3><p>${esc(ui.emptySearch)}</p>`;
    return;
  }
  panel.innerHTML = `
    <div class="eyebrow">${esc(ui.selectedCountry)}</div>
    <span class="code">${esc(country.iso2)}</span>
    <h3>${esc(country.name)}</h3>
    <span class="caption">${esc(country.regionLabel)}</span>
    <p>${esc(ui.countryTeamPending)}</p>
    <a class="action" href="${esc(runtime.routes.teams)}?country=${esc(country.iso2)}">
      ${esc(ui.viewTeam)}<span class="arrow" aria-hidden="true">↗</span>
    </a>
  `;
}

function initMaps(): void {
  const pins = document.querySelectorAll<HTMLButtonElement>('.pin');
  if (!pins.length) return;
  pins.forEach((pin) => pin.addEventListener('click', () => mapDetail(pin.dataset.country || '')));
  const asked = params.get('country');
  const initial = asked && byCode(asked) ? asked : 'SG';
  mapDetail(initial);
}

/* ----------------------------------------------------------------- heroes */

function initHero(): void {
  const motion = document.getElementById('motion');
  if (motion) {
    motion.addEventListener('click', () => {
      const paused = document.body.classList.toggle('motion-off');
      motion.setAttribute('aria-pressed', String(paused));
      motion.textContent = paused ? String(ui.resume ?? 'Resume') : String(ui.pause ?? 'Pause');
    });
  }
  const select = document.getElementById('heroRegion') as HTMLSelectElement | null;
  const info = document.getElementById('heroRegionInfo');
  const link = document.getElementById('heroRegionLink') as HTMLAnchorElement | null;
  if (!select || !info || !link) return;
  const sync = () => {
    const region = select.value;
    const count = region ? countries.filter((country) => country.regionId === region).length : countries.length;
    info.textContent = fill(ui.networkResult ?? '{count}', { count });
    link.href = region ? `${runtime.routes.network}?region=${encodeURIComponent(region)}` : runtime.routes.network;
  };
  select.addEventListener('change', sync);
  sync();
}

/* ------------------------------------------------------------- directory */

function countryCell(country: Country): string {
  return `
    <button type="button" class="countrycell" data-code="${esc(country.iso2)}">
      <span class="code">${esc(country.iso2)}</span>
      <span class="arrow" aria-hidden="true">↗</span>
      <strong>${esc(country.name)}</strong>
      <small>${esc(country.regionLabel)}</small>
    </button>
  `;
}

function teamRow(country: Country): string {
  const members = country.members ?? [];
  return `
    <article class="teamrow" data-code="${esc(country.iso2)}">
      <div class="countryid">
        <span class="code">${esc(country.iso2)}</span>
        <div>
          <h3>${esc(country.name)}</h3>
          <p class="caption">${esc(country.regionLabel)}</p>
        </div>
      </div>
      ${
        members.length
          ? `<div class="rosterlines">${members
              .map(
                (member) =>
                  `<div class="slot"><p class="name">${esc(member.name)}</p><p class="role">${esc(member.role)}</p></div>`,
              )
              .join('')}</div>`
          : `<div><p class="note">${esc(ui.countryTeamPending)}</p><a class="action" href="${esc(runtime.routes.contact)}?country=${esc(country.iso2)}">${esc(ui.enquireCountry)}<span class="arrow" aria-hidden="true">↗</span></a></div>`
      }
    </article>
  `;
}

function initDirectory(): void {
  const out = document.getElementById('directory');
  if (!out) return;
  const team = out.classList.contains('teamlist');
  const pageSize = Number(out.dataset.pagesize || (team ? 9 : 12));
  const search = document.getElementById('search') as HTMLInputElement | null;
  const region = document.getElementById('region') as HTMLSelectElement | null;
  const clear = document.getElementById('clear');
  const pager = document.getElementById('pager');
  const count = document.getElementById('count');
  const askedCountry = params.get('country');
  let pageIndex = 1;

  if (region && params.get('region')) region.value = params.get('region') || '';

  const query = () => (search?.value || '').toLocaleLowerCase();

  const render = () => {
    const q = query();
    const filtered = countries.filter((country) => {
      const regionOk = !region?.value || region.value === country.regionId;
      const text = `${country.searchText} ${country.iso2} ${country.regionLabel}`.toLocaleLowerCase();
      return regionOk && text.includes(q);
    });
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    pageIndex = Math.min(Math.max(1, pageIndex), pages);
    const batch = filtered.slice((pageIndex - 1) * pageSize, pageIndex * pageSize);

    out.innerHTML = batch.length
      ? batch.map((country) => (team ? teamRow(country) : countryCell(country))).join('')
      : `<div class="empty"><h3>${esc(ui.emptySearchTitle)}</h3><p>${esc(ui.emptySearch)}</p></div>`;

    if (count) {
      count.textContent = fill(ui.resultRange ?? '{start}–{end} of {total}', {
        start: filtered.length ? (pageIndex - 1) * pageSize + 1 : 0,
        end: Math.min(pageIndex * pageSize, filtered.length),
        total: filtered.length,
      });
    }
    if (pager) {
      pager.innerHTML =
        pages > 1
          ? `<button type="button" data-page="${pageIndex - 1}" ${pageIndex === 1 ? 'disabled' : ''}>${esc(ui.prevPage)}</button>
             <span class="caption">${fill(ui.pageOf ?? '{page} / {pages}', { page: pageIndex, pages })}</span>
             <button type="button" data-page="${pageIndex + 1}" ${pageIndex === pages ? 'disabled' : ''}>${esc(ui.nextPage)}</button>`
          : '';
      pager.querySelectorAll<HTMLButtonElement>('button[data-page]').forEach((button) => {
        button.addEventListener('click', () => {
          pageIndex = Number(button.dataset.page || 1);
          render();
        });
      });
    }
    if (!team) {
      out.querySelectorAll<HTMLButtonElement>('.countrycell').forEach((button) => {
        const code = button.dataset.code || '';
        if (code === askedCountry) button.classList.add('active');
        button.addEventListener('click', () => {
          if (runtime.page === 'partners') return;
          window.location.href = `${runtime.routes.teams}?country=${encodeURIComponent(code)}`;
        });
      });
    }
  };

  search?.addEventListener('input', () => {
    pageIndex = 1;
    render();
  });
  region?.addEventListener('change', () => {
    pageIndex = 1;
    render();
  });
  clear?.addEventListener('click', () => {
    if (search) search.value = '';
    if (region) region.value = '';
    pageIndex = 1;
    render();
  });
  render();

  if (askedCountry) {
    const target = out.querySelector<HTMLElement>(`[data-code="${askedCountry}"]`);
    target?.classList.add('active');
    target?.scrollIntoView({ block: 'center' });
  }
}

/* ---------------------------------------------------------------- cases */

function initCases(): void {
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-case]'));
  const out = document.getElementById('caseResults');
  if (!buttons.length || !out) return;
  const articles = Array.from(out.querySelectorAll<HTMLElement>('.casearticle'));
  const apply = (key: string) => {
    articles.forEach((article) => {
      article.hidden = key !== 'all' && article.dataset.kind !== key;
    });
    buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.case === key)));
  };
  buttons.forEach((button) => button.addEventListener('click', () => apply(button.dataset.case || 'all')));
  apply('all');

  const hash = window.location.hash.replace('#', '');
  if (hash) {
    const target = document.getElementById(`case-${hash}`) || document.getElementById(hash);
    target?.scrollIntoView({ block: 'start' });
  }
}

/* ------------------------------------------------------------- partners */

function initPartners(): void {
  const out = document.getElementById('partnerCountries');
  if (!out) return;
  const holder = document.getElementById('partner-pathways-data');
  let payload: { openLocal: string; data: Array<{ iso2: string; name: string; regionId: string; regionLabel: string; sectors: Array<{ title: string; body: string; href: string }> }> } = { openLocal: '', data: [] };
  if (holder?.textContent) {
    try {
      payload = JSON.parse(holder.textContent);
    } catch {
      payload = { openLocal: '', data: [] };
    }
  }
  const detail = document.getElementById('partnerCountryDetail');
  const pager = document.getElementById('partnerPager');
  const search = document.getElementById('search') as HTMLInputElement | null;
  const region = document.getElementById('region') as HTMLSelectElement | null;
  const clear = document.getElementById('clear');
  const pageSize = Number(out.dataset.pagesize || 12);
  let pageIndex = 1;
  let selected = 'SG';

  const show = (code: string) => {
    const entry = payload.data.find((row) => row.iso2 === code);
    if (!detail || !entry) return;
    selected = code;
    const sector = entry.sectors[0];
    detail.innerHTML = `
      <div class="eyebrow">${esc(ui.selectedCountry)}</div>
      <span class="code">${esc(entry.iso2)}</span>
      <h3>${esc(entry.name)}</h3>
      <span class="caption">${esc(entry.regionLabel)}</span>
      ${sector ? `<p style="margin-top:14px"><strong>${esc(sector.title)}</strong></p><p>${esc(sector.body)}</p>` : ''}
      <p class="note">${esc(ui.invitation ?? '')}</p>
      <a class="action" href="${esc(runtime.routes.contact)}?topic=partnership&country=${esc(code)}">
        ${esc(payload.openLocal || ui.openLocal || '')}<span class="arrow" aria-hidden="true">↗</span>
      </a>
    `;
    out.querySelectorAll<HTMLElement>('.countrycell').forEach((cell) => {
      cell.classList.toggle('active', cell.dataset.code === code);
    });
  };

  const render = () => {
    const q = (search?.value || '').toLocaleLowerCase();
    const rows = payload.data.filter((row) => {
      const regionOk = !region?.value || region.value === row.regionId;
      return regionOk && `${row.name} ${row.iso2} ${row.regionLabel}`.toLocaleLowerCase().includes(q);
    });
    const pages = Math.max(1, Math.ceil(rows.length / pageSize));
    pageIndex = Math.min(Math.max(1, pageIndex), pages);
    const batch = rows.slice((pageIndex - 1) * pageSize, pageIndex * pageSize);
    out.innerHTML = batch.length
      ? batch
          .map(
            (row) => `
        <button type="button" class="countrycell${row.iso2 === selected ? ' active' : ''}" data-code="${esc(row.iso2)}">
          <span class="code">${esc(row.iso2)}</span>
          <span class="arrow" aria-hidden="true">↗</span>
          <strong>${esc(row.name)}</strong>
          <small>${esc(row.regionLabel)}</small>
        </button>`,
          )
          .join('')
      : `<div class="empty"><h3>${esc(ui.emptySearchTitle)}</h3><p>${esc(ui.emptySearch)}</p></div>`;
    out.querySelectorAll<HTMLButtonElement>('.countrycell').forEach((button) => {
      button.addEventListener('click', () => show(button.dataset.code || ''));
    });
    if (pager) {
      pager.innerHTML =
        pages > 1
          ? `<button type="button" data-page="${pageIndex - 1}" ${pageIndex === 1 ? 'disabled' : ''}>${esc(ui.prevPage)}</button>
             <span class="caption">${fill(ui.pageOf ?? '{page} / {pages}', { page: pageIndex, pages })}</span>
             <button type="button" data-page="${pageIndex + 1}" ${pageIndex === pages ? 'disabled' : ''}>${esc(ui.nextPage)}</button>`
          : '';
      pager.querySelectorAll<HTMLButtonElement>('button[data-page]').forEach((button) => {
        button.addEventListener('click', () => {
          pageIndex = Number(button.dataset.page || 1);
          render();
        });
      });
    }
  };

  search?.addEventListener('input', () => {
    pageIndex = 1;
    render();
  });
  region?.addEventListener('change', () => {
    pageIndex = 1;
    render();
  });
  clear?.addEventListener('click', () => {
    if (search) search.value = '';
    if (region) region.value = '';
    pageIndex = 1;
    render();
  });
  render();
  show('SG');
}

/* ------------------------------------------------------------------ form */

function initForm(): void {
  const form = document.getElementById('contactForm') as HTMLFormElement | null;
  if (!form) return;
  const topic = document.getElementById('topic') as HTMLSelectElement | null;
  const subject = document.getElementById('subject') as HTMLInputElement | null;
  const recipient = document.getElementById('recipient');
  const status = document.getElementById('formStatus');
  const plain = document.getElementById('plainDraft');
  const copy = document.getElementById('copy');
  const config = runtime.contact;
  const routes = config?.routes ?? { general: 'contact@singaporeyouth.com', partnership: 'partner@singaporeyouth.com' };
  const copyText = config?.copy ?? {};

  if (topic) topic.value = params.get('topic') === 'partnership' ? 'partnership' : 'general';

  const sync = () => {
    const key = topic?.value === 'partnership' ? 'partnership' : 'general';
    if (recipient) recipient.textContent = routes[key] ?? '';
    if (!subject || !config) return;
    const areaId = params.get('area');
    const area = areaId ? config.areas?.[areaId] : '';
    const countryCode = params.get('country');
    const country = countryCode ? byCode(countryCode) : undefined;
    if (area) {
      subject.value = fill(key === 'partnership' ? config.templates.area : config.templates.areaGeneral, { area });
    } else if (country) {
      subject.value = fill(config.templates.country, { country: country.name });
    } else {
      subject.value = key === 'partnership' ? config.templates.partnership : config.templates.general;
    }
  };
  topic?.addEventListener('change', sync);
  sync();

  const draft = () => {
    const name = (document.getElementById('name') as HTMLInputElement)?.value ?? '';
    const organisation = (document.getElementById('organisation') as HTMLInputElement)?.value ?? '';
    const email = (document.getElementById('email') as HTMLInputElement)?.value ?? '';
    const message = (document.getElementById('message') as HTMLTextAreaElement)?.value ?? '';
    const body = `${message}\n\n${config?.labels?.name ?? 'Name'}: ${name}${
      organisation ? `\n${config?.labels?.organisation ?? 'Organisation'}: ${organisation}` : ''
    }${email ? `\n${config?.labels?.email ?? 'Email'}: ${email}` : ''}`;
    return {
      body,
      plain: `${config?.labels?.to ?? 'To'}: ${recipient?.textContent ?? ''}\n${config?.labels?.subject ?? 'Subject'}: ${
        subject?.value ?? ''
      }\n\n${body}`,
    };
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const payload = draft();
    const to = recipient?.textContent || routes.general;
    window.location.href = `mailto:${to}?subject=${encodeURIComponent(subject?.value || '')}&body=${encodeURIComponent(payload.body)}`;
  });

  copy?.addEventListener('click', async () => {
    if (!form.reportValidity()) return;
    const payload = draft();
    if (plain) {
      plain.textContent = payload.plain;
      plain.classList.add('show');
    }
    try {
      await navigator.clipboard.writeText(payload.plain);
      if (status) status.textContent = copyText.success ?? '';
    } catch {
      if (status) status.textContent = copyText.error ?? '';
    }
  });
}

/* ------------------------------------------------------------------ boot */

function boot(): void {
  initHeader();
  initRails();
  initMaps();
  initHero();
  initDirectory();
  initCases();
  initPartners();
  initForm();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}

export {};
