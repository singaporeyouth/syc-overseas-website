/**
 * V16 client behaviour.
 *
 * Progressive enhancement for the three V16 interactive surfaces:
 *  1. immersive hero — three-theme switcher, arrow-key support, pause-motion and
 *     pointer parallax (all gated by prefers-reduced-motion);
 *  2. partnerships — six-sector explorer and the 36-country proposed-pathway
 *     browser (search, region filter, pagination, map pins, deep links).
 *
 * No network access, no framework, no data beyond the server-rendered JSON
 * islands, so the public bundle cannot leak internal outreach material.
 */

type Dict = Record<string, any>;

function readJson<T extends Dict>(id: string): T | null {
  const el = document.getElementById(id);
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || '{}') as T;
  } catch {
    return null;
  }
}

function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => {
    const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[ch];
  });
}

const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ------------------------------------------------------------------ hero */

function initHero(): void {
  const root = document.querySelector<HTMLElement>('[data-hero]');
  if (!root) return;
  const data = readJson('v16-hero-data');
  if (!data) return;

  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('.scene-tab'));
  const photo = root.querySelector<HTMLImageElement>('[data-stage-photo]');
  const no = root.querySelector<HTMLElement>('[data-scene-no]');
  const title = root.querySelector<HTMLElement>('[data-scene-title]');
  const body = root.querySelector<HTMLElement>('[data-scene-body]');
  const link = root.querySelector<HTMLAnchorElement>('[data-scene-link]');
  const toggle = root.querySelector<HTMLButtonElement>('[data-motion-toggle]');
  const scenes: Dict[] = data.scenes ?? [];
  if (!tabs.length || !scenes.length) return;

  let index = 0;
  let paused = false;

  const apply = (next: number): void => {
    const scene = scenes[next];
    if (!scene) return;
    index = next;
    if (photo && photo.getAttribute('src') !== scene.image) {
      photo.src = scene.image;
    }
    if (no) no.textContent = scene.number;
    if (title) title.textContent = scene.title;
    if (body) body.textContent = scene.body;
    if (link) {
      link.href = scene.href;
      link.textContent = scene.label;
    }
    tabs.forEach((tab, i) => {
      const active = i === next;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  };

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => apply(i));
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      const next = (i + delta + tabs.length) % tabs.length;
      apply(next);
      tabs[next]?.focus();
    });
  });

  const setPaused = (value: boolean): void => {
    paused = value;
    root.classList.toggle('motion-paused', value);
    if (toggle) {
      toggle.setAttribute('aria-pressed', value ? 'true' : 'false');
      toggle.textContent = value ? data.resume : data.pause;
    }
  };

  toggle?.addEventListener('click', () => setPaused(!paused));

  if (motionQuery.matches) {
    setPaused(true);
  }

  // Pointer parallax: only when motion is welcome and the pointer is precise.
  if (!motionQuery.matches && window.matchMedia('(pointer:fine)').matches) {
    let frame = 0;
    root.addEventListener('pointermove', (event) => {
      if (paused) return;
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const rect = root.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width - 0.5) * -22;
        const y = ((event.clientY - rect.top) / rect.height - 0.5) * -16;
        root.style.setProperty('--mx', `${x.toFixed(2)}px`);
        root.style.setProperty('--my', `${y.toFixed(2)}px`);
      });
    });
    root.addEventListener('pointerleave', () => {
      root.style.setProperty('--mx', '0px');
      root.style.setProperty('--my', '0px');
    });
  }
}

/* ---------------------------------------------------------- partnerships */

function initSectors(): void {
  const data = readJson('v16-partners-data');
  if (!data) return;
  const nav = document.querySelector<HTMLElement>('.sector-nav');
  const detail = document.getElementById('sector-detail');
  if (!nav || !detail) return;

  const buttons = Array.from(nav.querySelectorAll<HTMLButtonElement>('.sector-btn'));
  const sectors: Dict[] = data.sectors ?? [];
  if (!buttons.length || !sectors.length) return;

  const render = (index: number): void => {
    const item = sectors[index];
    if (!item) return;
    detail.innerHTML = `
      <span class="sector-meta">${esc(item.title)}</span>
      <h3>${esc(item.title)}</h3>
      <p>${esc(item.body)}</p>
      ${item.cta ? `<a class="button electric" href="${esc(item.cta.href)}">${esc(item.cta.label)}</a>` : ''}
    `;
    buttons.forEach((button, i) => {
      const active = i === index;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  };

  buttons.forEach((button, i) => {
    button.addEventListener('click', () => render(i));
    button.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const next = (i + delta + buttons.length) % buttons.length;
      render(next);
      buttons[next]?.focus();
    });
  });
}

interface Pathway {
  iso2: string;
  name: string;
  regionId: string;
  region: string;
  lat: number;
  lon: number;
  sector: string;
  sectorLabel: string;
  contactHref: string;
  teamHref: string;
}

const PATHWAY_PAGE_SIZE = 12;

function initPathwayBrowser(): void {
  const data = readJson('v16-partners-data');
  if (!data) return;
  const rowsHost = document.querySelector<HTMLElement>('[data-pathway-rows]');
  const panel = document.getElementById('pathway-panel');
  const map = document.querySelector<HTMLElement>('[data-pathway-map]');
  if (!rowsHost || !panel || !map) return;

  const rows: Pathway[] = data.pathways ?? [];
  const labels: Dict = data.labels ?? {};
  const search = document.getElementById('pathway-search') as HTMLInputElement | null;
  const region = document.getElementById('pathway-region') as HTMLSelectElement | null;
  const pager = document.querySelector<HTMLElement>('[data-pathway-pager]');
  const pageLabel = document.querySelector<HTMLElement>('[data-page-label]');
  const prev = document.querySelector<HTMLButtonElement>('[data-page="prev"]');
  const next = document.querySelector<HTMLButtonElement>('[data-page="next"]');
  const pins = Array.from(map.querySelectorAll<HTMLButtonElement>('.pin'));

  let page = 0;
  let active = rows[0]?.iso2 ?? '';
  let filtered: Pathway[] = rows;

  const showCountry = (iso2: string): void => {
    const row = rows.find((r) => r.iso2 === iso2);
    if (!row) return;
    active = iso2;
    panel.innerHTML = `
      <span class="overline">${esc(row.region)}</span>
      <h3 data-panel-country>${esc(row.name)}</h3>
      <div class="tagline">
        <span class="chip proposed">${esc(labels.pathwayOnly)}</span>
        <span class="chip sector">${esc(row.sectorLabel)}</span>
      </div>
      <p>${esc(labels.regionSelect)} · ${esc(row.region)}</p>
      <a class="button secondary" href="${esc(row.contactHref)}">${esc(labels.openLocal)}</a>
    `;
    pins.forEach((pin) => {
      pin.classList.toggle('active', pin.getAttribute('data-pathway-pin') === iso2);
    });
  };

  const renderRows = (): void => {
    const totalPages = Math.max(1, Math.ceil(filtered.length / PATHWAY_PAGE_SIZE));
    if (page >= totalPages) page = totalPages - 1;
    if (page < 0) page = 0;
    const slice = filtered.slice(page * PATHWAY_PAGE_SIZE, page * PATHWAY_PAGE_SIZE + PATHWAY_PAGE_SIZE);
    rowsHost.innerHTML = slice.length
      ? slice
          .map(
            (row) => `
        <article class="pathway-row">
          <button class="pathway-country" type="button" data-pathway-open="${esc(row.iso2)}">
            <span class="code">${esc(row.iso2)}</span>
            <span><strong>${esc(row.name)}</strong><small>${esc(row.region)}</small></span>
          </button>
          <div class="pathway-area">
            <span class="chip sector">${esc(row.sectorLabel)}</span>
            <span class="chip proposed">${esc(labels.pathwayOnly)}</span>
            <a href="${esc(row.contactHref)}">${esc(labels.openLocal)}</a>
          </div>
        </article>`,
          )
          .join('')
      : `<p class="pathway-empty">${esc(labels.noMatch)}</p>`;

    rowsHost.querySelectorAll<HTMLButtonElement>('[data-pathway-open]').forEach((button) => {
      button.addEventListener('click', () => showCountry(button.getAttribute('data-pathway-open') || ''));
    });

    if (pager) pager.hidden = filtered.length <= PATHWAY_PAGE_SIZE;
    if (pageLabel) {
      pageLabel.textContent = `${page + 1} / ${totalPages} · ${filtered.length}`;
    }
    if (prev) prev.disabled = page === 0;
    if (next) next.disabled = page >= totalPages - 1;
  };

  const applyFilter = (): void => {
    const term = (search?.value ?? '').trim().toLowerCase();
    const regionId = region?.value ?? '';
    filtered = rows.filter((row) => {
      const matchesRegion = !regionId || row.regionId === regionId;
      const haystack = `${row.name} ${row.iso2} ${row.sectorLabel} ${row.region}`.toLowerCase();
      const matchesTerm = !term || haystack.includes(term);
      return matchesRegion && matchesTerm;
    });
    page = 0;
    map.querySelectorAll<HTMLButtonElement>('.pin').forEach((pin) => {
      const iso2 = pin.getAttribute('data-pathway-pin');
      const visible = filtered.some((row) => row.iso2 === iso2);
      pin.hidden = !visible;
    });
    renderRows();
  };

  search?.addEventListener('input', applyFilter);
  region?.addEventListener('change', applyFilter);
  prev?.addEventListener('click', () => {
    page -= 1;
    renderRows();
  });
  next?.addEventListener('click', () => {
    page += 1;
    renderRows();
  });
  pins.forEach((pin) => {
    pin.addEventListener('click', () => showCountry(pin.getAttribute('data-pathway-pin') || ''));
  });

  // Deep link: ?country=SG (+ optional #country path). Ignored when unknown.
  const requested = new URLSearchParams(window.location.search).get('country');
  if (requested && rows.some((row) => row.iso2 === requested.toUpperCase())) {
    showCountry(requested.toUpperCase());
  } else if (active) {
    showCountry(active);
  }

  renderRows();
}

/* ------------------------------------------------------------------ boot */

function boot(): void {
  initHero();
  initSectors();
  initPathwayBrowser();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}

export {};
