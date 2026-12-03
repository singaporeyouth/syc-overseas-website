import localeNotices from '../content/v10/locale_notices.json';

/**
 * V9 client interactions.
 * Ported from the V9 pack renderer (SYC_V9_Development_Pack/preview/preview.js) without any
 * fixture payload: every country card, directory entry and map detail is server-rendered, so
 * this script only filters, pages and swaps DOM fragments.
 *
 * V9 additions over V8:
 *  - Global Network: map + country summary stays equal-height, the old right-hand long list is
 *    gone and replaced by a full-width 4-column directory with 12 items per page;
 *  - Country Teams: 12 countries per page with search + region filtering, `?country=ISO2`
 *    pins a single country, and every filter change returns to page 1;
 *  - map picks and directory picks stay in sync in both directions.
 */

type El = HTMLElement;

const q = <T extends El>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T | null;
const qa = <T extends El>(sel: string, root: ParentNode = document) =>
  Array.from(root.querySelectorAll(sel)) as T[];

const PAGE_SIZE = 12;

interface Labels {
  resultRange: string;
  pageOf: string;
  prevPage: string;
  nextPage: string;
  teamsTotal: string;
  networkResult: string;
  teamResult: string;
}

const labels: Labels = (() => {
  const node = q<HTMLElement>('#v9-labels');
  const d = node?.dataset ?? ({} as DOMStringMap);
  return {
    resultRange: d.resultRange || '{start}–{end} of {total}',
    pageOf: d.pageOf || 'Page {page} of {pages}',
    prevPage: d.prevPage || 'Previous',
    nextPage: d.nextPage || 'Next',
    teamsTotal: d.teamsTotal || '',
    networkResult: d.networkResult || '{count} country connections',
    teamResult: d.teamResult || 'Showing {shown} of {total} countries',
  };
})();

const fill = (template: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce(
    (text, [key, value]) => text.split(`{${key}}`).join(String(value)),
    template,
  );

const rangeText = (start: number, end: number, total: number) =>
  fill(labels.resultRange, { start, end, total });

function initMenu() {
  const toggle = q<HTMLButtonElement>('#menutoggle');
  const nav = q<HTMLElement>('#primarynav');
  if (!toggle || !nav) return;
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  });
  qa<HTMLAnchorElement>('a', nav).forEach((link) =>
    link.addEventListener('click', () => {
      nav.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
    }),
  );
}

function initLanguage() {
  const select = q<HTMLSelectElement>('#langselect');
  if (!select) return;
  const path = select.dataset.path || '/';
  select.addEventListener('change', () => {
    const code = select.value;
    const clean = path.replace(/^\/+|\/+$/g, '');
    const target = code === 'en' ? (clean ? `/${clean}/` : '/') : clean ? `/${code}/${clean}/` : `/${code}/`;
    window.location.href = `${target}${window.location.search}${window.location.hash}`;
  });
}

/** Shared pagination control: prev / page x of y / next. */
function renderPagination(
  container: HTMLElement | null,
  page: number,
  total: number,
  onGo: (next: number) => void,
) {
  if (!container) return;
  container.innerHTML = '';
  if (total <= 1) return;

  const make = (label: string, target: number, disabled: boolean) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn secondary';
    button.textContent = label;
    button.disabled = disabled;
    if (!disabled) button.addEventListener('click', () => onGo(target));
    return button;
  };

  const status = document.createElement('span');
  status.textContent = fill(labels.pageOf, { page, pages: total });

  container.append(make(labels.prevPage, page - 1, page <= 1), status, make(labels.nextPage, page + 1, page >= total));
}

function showDetail(store: HTMLElement, detail: HTMLElement, iso: string) {
  const template = store.querySelector<HTMLTemplateElement>(`template[data-detail="${iso}"]`);
  if (!template) return;
  detail.innerHTML = '';
  detail.appendChild(template.content.cloneNode(true));
}

function showEmptyDetail(store: HTMLElement, detail: HTMLElement) {
  const template = store.querySelector<HTMLTemplateElement>('template[data-detail="__empty"]');
  if (!template) return;
  detail.innerHTML = '';
  detail.appendChild(template.content.cloneNode(true));
}

function syncPins(pins: HTMLButtonElement[], selected: string, visible: Set<string>) {
  pins.forEach((pin) => {
    const iso = pin.dataset.pin || '';
    const active = iso === selected;
    pin.classList.toggle('active', active);
    pin.setAttribute('aria-pressed', String(active));
    pin.hidden = visible.size > 0 && !visible.has(iso);
    if (active) pin.classList.add('is-active');
    else pin.classList.remove('is-active');
  });
}

function initMap() {
  const detail = q<HTMLElement>('#mapdetail');
  const store = q<HTMLElement>('#mapdetail-templates');
  if (!detail || !store) return;
  // The Global Network page drives the same map through initNetwork(); do not double-bind.
  if (q('#netlist')) return;

  const pins = qa<HTMLButtonElement>('[data-pin]');
  const pick = (iso: string) => {
    showDetail(store, detail, iso);
    syncPins(pins, iso, new Set());
  };

  pins.forEach((pin) => {
    pin.addEventListener('click', () => pick(pin.dataset.pin || ''));
    pin.addEventListener('mouseenter', () => pin.classList.add('is-active'));
    pin.addEventListener('mouseleave', () => {
      if (!pin.classList.contains('active')) pin.classList.remove('is-active');
    });
  });

  const requested = (new URLSearchParams(window.location.search).get('country') || '').toUpperCase();
  const first = requested || pins[0]?.dataset.pin || '';
  if (first) pick(first);
}

function initNetwork() {
  const list = q<HTMLElement>('#netlist');
  if (!list) return;

  const detail = q<HTMLElement>('#mapdetail');
  const store = q<HTMLElement>('#mapdetail-templates');
  const search = q<HTMLInputElement>('#netsearch');
  const region = q<HTMLSelectElement>('#netregion');
  const clear = q<HTMLButtonElement>('#netclear');
  const count = q<HTMLElement>('#netcount');
  const pages = q<HTMLElement>('#netpages');
  const pins = qa<HTMLButtonElement>('[data-pin]');
  const cards = qa<HTMLButtonElement>('.v9-net-card', list);

  let page = 1;
  let visible = cards.slice();

  const total = () => visible.length;

  const pick = (iso: string, scrollToDetail = false) => {
    if (store && detail) showDetail(store, detail, iso);
    syncPins(pins, iso, new Set(visible.map((card) => card.dataset.country || '')));
    cards.forEach((card) => {
      const active = card.dataset.country === iso;
      card.classList.toggle('active', active);
      card.setAttribute('aria-pressed', String(active));
    });
    const index = visible.findIndex((card) => card.dataset.country === iso);
    if (index >= 0) {
      const target = Math.floor(index / PAGE_SIZE) + 1;
      if (target !== page) {
        page = target;
        draw();
      }
    }
    if (scrollToDetail && detail) {
      detail.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  };

  const draw = () => {
    const pagesTotal = Math.max(1, Math.ceil(total() / PAGE_SIZE));
    if (page > pagesTotal) page = pagesTotal;
    const start = (page - 1) * PAGE_SIZE;
    const end = Math.min(start + PAGE_SIZE, total());

    cards.forEach((card) => {
      const index = visible.indexOf(card);
      card.hidden = index < 0 || index < start || index >= end;
    });

    if (count) {
      count.textContent =
        total() === 0
          ? ''
          : `${fill(labels.networkResult, { count: total() })} · ${rangeText(total() ? start + 1 : 0, end, total())}`;
    }

    renderPagination(pages, page, pagesTotal, (next) => {
      page = next;
      draw();
      q<HTMLElement>('#network-directory')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  };

  const filter = (resetPage = true) => {
    const term = (search?.value || '').trim().toLowerCase();
    const selected = region?.value || '';
    visible = cards.filter((card) => {
      const hay = (card.dataset.search || '').toLowerCase();
      const matchTerm = !term || hay.includes(term);
      const matchRegion = !selected || card.dataset.region === selected;
      return matchTerm && matchRegion;
    });
    if (resetPage) page = 1;

    const isos = new Set(visible.map((card) => card.dataset.country || ''));
    pins.forEach((pin) => {
      pin.hidden = !isos.has(pin.dataset.pin || '');
    });

    if (!visible.length) {
      cards.forEach((card) => {
        card.hidden = true;
      });
      syncPins(pins, '', new Set());
      if (store && detail) showEmptyDetail(store, detail);
      draw();
      return;
    }

    const selectedIso =
      visible.find((card) => card.classList.contains('active'))?.dataset.country ||
      visible[0].dataset.country ||
      '';
    pick(selectedIso);
    draw();
  };

  cards.forEach((card) =>
    card.addEventListener('click', () => pick(card.dataset.country || '', true)),
  );

  pins.forEach((pin) => {
    pin.addEventListener('click', () => pick(pin.dataset.pin || ''));
    pin.addEventListener('mouseenter', () => pin.classList.add('is-active'));
    pin.addEventListener('mouseleave', () => {
      if (!pin.classList.contains('active')) pin.classList.remove('is-active');
    });
  });

  search?.addEventListener('input', () => filter());
  region?.addEventListener('change', () => filter());
  clear?.addEventListener('click', () => {
    if (search) search.value = '';
    if (region) region.value = '';
    filter();
    search?.focus();
  });

  filter(false);
}

function initTeams() {
  const grid = q<HTMLElement>('#teamgrid');
  if (!grid) return;

  const search = q<HTMLInputElement>('#teamsearch');
  const region = q<HTMLSelectElement>('#teamregion');
  const clear = q<HTMLButtonElement>('#teamclear');
  const count = q<HTMLElement>('#teamcount');
  const empty = q<HTMLElement>('#teamempty');
  const pages = q<HTMLElement>('#teampages');
  const cards = qa<HTMLElement>('.v9-country', grid);
  const teamsTotalTemplate = grid.dataset.teamsTotal || '';
  const teamsTotalCount = Number(grid.dataset.teamsTotalCount || 0) || cards.length;

  let page = 1;
  let visible = cards.slice();
  const pinned = (new URLSearchParams(window.location.search).get('country') || '').toUpperCase();
  let pinCode = pinned;

  const draw = () => {
    const pagesTotal = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
    if (page > pagesTotal) page = pagesTotal;
    const start = (page - 1) * PAGE_SIZE;
    const end = Math.min(start + PAGE_SIZE, visible.length);

    cards.forEach((card) => {
      const index = visible.indexOf(card);
      card.hidden = index < 0 || index < start || index >= end;
    });

    if (count) {
      const text = visible.length
        ? rangeText(start + 1, end, visible.length)
        : fill(labels.teamResult, { shown: 0, total: cards.length });
      count.textContent = teamsTotalTemplate
        ? `${text} · ${fill(teamsTotalTemplate, { count: teamsTotalCount })}`
        : text;
    }

    renderPagination(pages, page, pagesTotal, (next) => {
      page = next;
      draw();
      grid.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });

    if (empty) empty.hidden = visible.length > 0;
    grid.hidden = visible.length === 0;
    [search, region, clear].forEach((el) => {
      if (el) el.disabled = false;
    });
  };

  const apply = (resetPage = true) => {
    const term = (search?.value || '').trim().toLowerCase();
    const selected = region?.value || '';
    visible = cards.filter((card) => {
      const hay = (card.dataset.search || '').toLowerCase();
      const matchTerm = !term || hay.includes(term);
      const matchRegion = !selected || card.dataset.region === selected;
      const matchPin = !pinCode || (card.dataset.iso || '').toUpperCase() === pinCode;
      return matchTerm && matchRegion && matchPin;
    });
    if (resetPage) page = 1;
    draw();
  };

  search?.addEventListener('input', () => {
    pinCode = '';
    apply();
  });
  region?.addEventListener('change', () => {
    pinCode = '';
    apply();
  });
  clear?.addEventListener('click', () => {
    pinCode = '';
    if (search) search.value = '';
    if (region) region.value = '';
    apply();
    search?.focus();
  });

  apply();

  if (pinCode) {
    const target = q<HTMLElement>(`#country-${CSS.escape(pinCode)}`, grid);
    if (target) {
      target.classList.add('is-active');
      target.scrollIntoView({ block: 'center' });
    }
  }
}

function initContact() {
  const form = q<HTMLFormElement>('#contactform');
  if (!form) return;
  const data = form.dataset;
  const topic = q<HTMLSelectElement>('#topic');
  const recipient = q<HTMLElement>('#recipient');
  const status = q<HTMLElement>('#formstatus');
  const manual = q<HTMLTextAreaElement>('#manualdraft');
  const params = new URLSearchParams(window.location.search);

  const routeFor = (value: string) =>
    value === 'partnership' ? data.toPartnership || '' : data.toGeneral || '';

  const setRecipient = () => {
    const value = topic?.value || 'general';
    const to = routeFor(value);
    if (recipient) recipient.textContent = `${data.msgTo}: ${to}`;
    form.dataset.currentTo = to;
  };

  const say = (message: string) => {
    if (status) status.textContent = message;
  };

  const buildDraft = () => {
    const name = q<HTMLInputElement>('#cname')?.value.trim() || '';
    const organisation = q<HTMLInputElement>('#organisation')?.value.trim() || '';
    const email = q<HTMLInputElement>('#cemail')?.value.trim() || '';
    const subject = q<HTMLInputElement>('#subject')?.value.trim() || '';
    const message = q<HTMLTextAreaElement>('#message')?.value.trim() || '';
    const lines = [message];
    const signature: string[] = [];
    if (name) signature.push(name);
    if (organisation) signature.push(organisation);
    if (email) signature.push(email);
    if (signature.length) lines.push('', '--', ...signature);
    return {
      subject,
      body: lines.join('\n'),
      to: form.dataset.currentTo || routeFor(topic?.value || 'general'),
    };
  };

  const copy = async (text: string, success: string) => {
    try {
      await navigator.clipboard.writeText(text);
      say(success);
    } catch {
      if (manual) {
        manual.value = text;
        manual.classList.remove('hidden');
        manual.select();
      }
      say(data.msgCopyError || '');
    }
  };

  const requested = params.get('topic');
  if (requested && topic) topic.value = requested === 'partnership' ? 'partnership' : 'general';

  const fillTemplate = (template: string, values: Record<string, string>) =>
    Object.entries(values).reduce(
      (text, [key, value]) => text.split(`{${key}}`).join(value),
      template,
    );

  const countryParam = (params.get('country') || '').toUpperCase();
  const areaParam = params.get('area') || '';
  let countryNames: Record<string, string> = {};
  try {
    countryNames = JSON.parse(data.countryNames || '{}');
  } catch {
    countryNames = {};
  }

  let areaNames: Record<string, string> = {};
  try {
    areaNames = JSON.parse(data.areaNames || '{}');
  } catch {
    areaNames = {};
  }

  const suggestedSubject = () => {
    const partnership = topic?.value === 'partnership';
    if (countryParam && countryNames[countryParam]) {
      return fillTemplate(data.countrySubject || '', { country: countryNames[countryParam] });
    }
    if (areaParam) {
      // ?area= carries a stable code (e.g. institution); the subject uses the reader-facing label.
      return fillTemplate((partnership ? data.subjectArea : data.subjectAreaGeneral) || '', {
        area: areaNames[areaParam] || areaParam,
      });
    }
    return (partnership ? data.subjectPartnership : data.subjectGeneral) || '';
  };

  const subjectField = q<HTMLInputElement>('#subject');
  let previousSuggestion = '';
  const applySuggestion = () => {
    if (!subjectField) return;
    const next = suggestedSubject();
    if (!subjectField.value || subjectField.value === previousSuggestion) {
      subjectField.value = next;
      previousSuggestion = next;
    }
  };

  applySuggestion();
  setRecipient();
  topic?.addEventListener('change', () => {
    setRecipient();
    applySuggestion();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    setRecipient();
    const draft = buildDraft();
    const subject =
      draft.subject ||
      (topic?.value === 'partnership' ? data.subjectPartnership : data.subjectGeneral) ||
      '';
    const mailto = `mailto:${draft.to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(draft.body)}`;
    say(data.msgDraftText || '');
    window.location.href = mailto;
  });

  q<HTMLButtonElement>('#copydraft')?.addEventListener('click', () => {
    setRecipient();
    const draft = buildDraft();
    const subject =
      draft.subject ||
      (topic?.value === 'partnership' ? data.subjectPartnership : data.subjectGeneral) ||
      '';
    void copy(
      `${data.msgSubject || 'Subject'}: ${subject}\n\n${draft.body}`,
      data.msgCopySuccess || '',
    );
  });

  qa<HTMLButtonElement>('[data-copy-email]').forEach((button) =>
    button.addEventListener('click', () => {
      void copy(button.dataset.copyEmail || '', data.msgCopyEmailSuccess || '');
    }),
  );
}

/**
 * V10 — Our Work editorial case filter.
 * Filters by data-case-type, keeps aria-pressed in sync, and opens the matching
 * case when the URL carries a #case-id anchor (home/AI sections deep-link here).
 */
function initCaseFilter() {
  const buttons = qa<HTMLButtonElement>('[data-case-filter]');
  const cases = qa<HTMLElement>('[data-case-id]');
  if (!buttons.length || !cases.length) return;

  const apply = (value: string) => {
    buttons.forEach((button) =>
      button.setAttribute('aria-pressed', button.dataset.caseFilter === value ? 'true' : 'false'),
    );
    cases.forEach((item) => {
      const type = item.dataset.caseType || '';
      item.hidden = value !== 'all' && type !== value;
    });
  };

  buttons.forEach((button) =>
    button.addEventListener('click', () => apply(button.dataset.caseFilter || 'all')),
  );

  const reveal = () => {
    const hash = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    if (!hash) return;
    const target = cases.find((item) => item.id === hash || item.dataset.caseId === hash);
    if (!target) return;
    apply('all');
    const details = target.querySelector('details');
    if (details) details.open = true;
    window.requestAnimationFrame(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  reveal();
  window.addEventListener('hashchange', reveal);
}

/**
 * V10 locale policy — a legacy-language visit is redirected to English with a
 * ?languageNotice=<locale> marker; show the localized notice so the switch is explicit.
 */
function initLocaleNotice() {
  const banner = q<HTMLElement>('#locale-notice');
  const text = q<HTMLElement>('#locale-notice-text');
  if (!banner || !text) return;

  const params = new URLSearchParams(window.location.search);
  const marker = params.get('languageNotice');
  if (!marker) return;

  const table = localeNotices as Record<string, { notice?: string }>;
  const copy = table[marker];
  if (!copy?.notice) return;

  text.textContent = copy.notice;
  banner.hidden = false;
  q<HTMLButtonElement>('#locale-notice-close')?.addEventListener('click', () => {
    banner.hidden = true;
  });
}

function boot() {
  initMenu();
  initLanguage();
  initMap();
  initNetwork();
  initTeams();
  initContact();
  initCaseFilter();
  initLocaleNotice();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

export {};
