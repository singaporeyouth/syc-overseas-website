/**
 * V8 client interactions.
 * Ported from the pack renderer (preview/preview.js) without any fixture data:
 * every list is server-rendered from published content, this script only filters the DOM.
 */

type El = HTMLElement;

const q = <T extends El>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T | null;
const qa = <T extends El>(sel: string, root: ParentNode = document) =>
  Array.from(root.querySelectorAll(sel)) as T[];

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
    })
  );
}

function initLanguage() {
  const select = q<HTMLSelectElement>('#langselect');
  if (!select) return;
  const path = select.dataset.path || '/';
  select.addEventListener('change', () => {
    const code = select.value;
    const clean = path.replace(/^\/+|\/+$/g, '');
    const target = code === 'en' ? clean ? `/${clean}/` : '/' : clean ? `/${code}/${clean}/` : `/${code}/`;
    window.location.href = `${target}${window.location.search}${window.location.hash}`;
  });
}

function initMap() {
  const detail = q<HTMLElement>('#mapdetail');
  const store = q<HTMLElement>('#mapdetail-templates');
  if (!detail || !store) return;

  const pins = qa<HTMLButtonElement>('[data-pin]');
  const rows = qa<HTMLButtonElement>('#teamgrid [data-country], #maprows [data-country]');

  const show = (iso: string) => {
    const template = store.querySelector<HTMLTemplateElement>(`template[data-detail="${iso}"]`);
    if (!template) return;
    detail.innerHTML = '';
    detail.appendChild(template.content.cloneNode(true));
    pins.forEach((pin) => {
      const active = pin.dataset.pin === iso;
      pin.classList.toggle('active', active);
      pin.classList.toggle('is-active', active);
      pin.setAttribute('aria-pressed', String(active));
    });
    rows.forEach((row) => {
      const active = row.dataset.country === iso;
      row.classList.toggle('is-active', active);
      row.setAttribute('aria-pressed', String(active));
    });
  };

  pins.forEach((pin) => {
    pin.addEventListener('click', () => show(pin.dataset.pin || ''));
    pin.addEventListener('mouseenter', () => pin.classList.add('is-active'));
    pin.addEventListener('mouseleave', () => {
      if (!pin.classList.contains('active')) pin.classList.remove('is-active');
    });
  });
  rows.forEach((row) => {
    row.addEventListener('click', () => show(row.dataset.country || ''));
    row.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        show(row.dataset.country || '');
      }
    });
  });

  const params = new URLSearchParams(window.location.search);
  const requested = (params.get('country') || '').toUpperCase();
  const first = requested || pins[0]?.dataset.pin || '';
  if (first) show(first);
}

function initTeams() {
  const grid = q<HTMLElement>('#teamgrid');
  if (!grid) return;
  const search = q<HTMLInputElement>('#teamsearch');
  const region = q<HTMLSelectElement>('#teamregion');
  const clear = q<HTMLButtonElement>('#teamclear');
  const count = q<HTMLElement>('#teamcount');
  const empty = q<HTMLElement>('#teamempty');
  const cards = qa<HTMLElement>('.country', grid);
  const template = count?.dataset.template || '';
  const params = new URLSearchParams(window.location.search);
  const initialCountry = (params.get('country') || '').toUpperCase();
  let pinned = initialCountry;

  const apply = () => {
    const term = (search?.value || '').trim().toLowerCase();
    const selected = region?.value || '';
    let shown = 0;
    cards.forEach((card) => {
      const hay = card.dataset.search || '';
      const matchTerm = !term || hay.includes(term);
      const matchRegion = !selected || card.dataset.region === selected;
      const matchPinned = !pinned || (card.dataset.iso || '').toUpperCase() === pinned;
      const visible = matchTerm && matchRegion && matchPinned;
      card.hidden = !visible;
      if (visible) shown += 1;
    });
    if (count && template) {
      count.textContent = template
        .replace('{shown}', String(shown))
        .replace('{total}', String(cards.length));
    }
    if (empty) empty.hidden = shown > 0;
    grid.hidden = shown === 0;
  };

  search?.addEventListener('input', () => {
    pinned = '';
    apply();
  });
  region?.addEventListener('change', () => {
    pinned = '';
    apply();
  });
  clear?.addEventListener('click', () => {
    pinned = '';
    if (search) search.value = '';
    if (region) region.value = '';
    apply();
    search?.focus();
  });
  apply();

  if (initialCountry) {
    const target = q<HTMLElement>(`#country-${CSS.escape(initialCountry)}`, grid);
    if (target) {
      target.classList.add('is-active');
      apply();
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
    return { subject, body: lines.join('\n'), to: form.dataset.currentTo || routeFor(topic?.value || 'general') };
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

  const fill = (template: string, values: Record<string, string>) =>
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

  const suggestedSubject = () => {
    const partnership = topic?.value === 'partnership';
    if (countryParam && countryNames[countryParam]) {
      return fill(data.countrySubject || '', { country: countryNames[countryParam] });
    }
    if (areaParam) {
      return fill((partnership ? data.subjectArea : data.subjectAreaGeneral) || '', { area: areaParam });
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
    const subject = draft.subject || (topic?.value === 'partnership' ? data.subjectPartnership : data.subjectGeneral) || '';
    const mailto = `mailto:${draft.to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(draft.body)}`;
    say(data.msgDraftText || '');
    window.location.href = mailto;
  });

  q<HTMLButtonElement>('#copydraft')?.addEventListener('click', () => {
    setRecipient();
    const draft = buildDraft();
    const subject = draft.subject || (topic?.value === 'partnership' ? data.subjectPartnership : data.subjectGeneral) || '';
    void copy(`${data.msgSubject || 'Subject'}: ${subject}\n\n${draft.body}`, data.msgCopySuccess || '');
  });

  qa<HTMLButtonElement>('[data-copy-email]').forEach((button) =>
    button.addEventListener('click', () => {
      void copy(button.dataset.copyEmail || '', data.msgCopyEmailSuccess || '');
    })
  );
}

function initNetwork() {
  const list = q<HTMLElement>('#netlist');
  if (!list) return;
  const search = q<HTMLInputElement>('#netsearch');
  const region = q<HTMLSelectElement>('#netregion');
  const clear = q<HTMLButtonElement>('#netclear');
  const count = q<HTMLElement>('#netcount');
  const rows = qa<HTMLButtonElement>('.listitem', list);
  const pins = qa<HTMLButtonElement>('[data-pin]');
  const template = count?.dataset.template || '';

  const apply = () => {
    const term = (search?.value || '').trim().toLowerCase();
    const selected = region?.value || '';
    const visible = new Set<string>();
    rows.forEach((row) => {
      const hay = row.dataset.search || '';
      const matchTerm = !term || hay.includes(term);
      const matchRegion = !selected || row.dataset.region === selected;
      const show = matchTerm && matchRegion;
      row.hidden = !show;
      if (show) visible.add(row.dataset.country || '');
    });
    pins.forEach((pin) => {
      pin.hidden = !visible.has(pin.dataset.pin || '');
    });
    if (count && template) {
      count.textContent = template.replace('{count}', String(visible.size));
    }
  };

  search?.addEventListener('input', apply);
  region?.addEventListener('change', apply);
  clear?.addEventListener('click', () => {
    if (search) search.value = '';
    if (region) region.value = '';
    apply();
    search?.focus();
  });
}

function boot() {
  initMenu();
  initLanguage();
  initMap();
  initNetwork();
  initTeams();
  initContact();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
