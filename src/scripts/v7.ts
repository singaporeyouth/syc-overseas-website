/* SYC V7 DOM interactions — progressive enhancement on top of SSR markup.
   Handles map pin/list linkage, Network search + region filter, and the
   Country Teams directory filter. All copy is supplied via data-* attributes
   from the Astro views so nothing is hard-coded to one locale. */
function v7Ready(fn: () => void) {
  if (document.readyState !== 'loading') fn();
  else document.addEventListener('DOMContentLoaded', fn);
}

v7Ready(() => {
  /* ---------------- Map cards (home + network) ---------------- */
  document.querySelectorAll<HTMLElement>('.mapcard').forEach((card) => {
    const detail = card.querySelector<HTMLElement>('[data-map-detail]');
    if (!detail) return;

    const pins = Array.from(card.querySelectorAll<HTMLElement>('.pin')) as HTMLElement[];
    const empty = detail.querySelector<HTMLElement>('[data-detail-empty]');
    const main = detail.querySelector<HTMLElement>('[data-detail-main]');
    let current = card.dataset.defaultCountry || pins[0]?.dataset.code || '';

    const setEmpty = (on: boolean) => {
      if (empty) empty.classList.toggle('hidden', !on);
      if (main) main.classList.toggle('hidden', on);
    };
    const setText = (sel: string, value: string) => {
      const el = detail.querySelector<HTMLElement>(sel);
      if (el) el.textContent = value;
    };

    const select = (code: string) => {
      const pin = pins.find((p) => p.dataset.code === code);
      if (!pin) {
        setEmpty(true);
        return;
      }
      current = code;
      setText('[data-detail-code]', pin.dataset.code || '');
      setText('[data-detail-region]', pin.dataset.region || '');
      setText('[data-detail-name]', pin.dataset.name || '');
      setText('[data-detail-note]', pin.dataset.note || '');
      const link = detail.querySelector<HTMLAnchorElement>('[data-detail-team]');
      if (link && pin.dataset.teamUrl) link.setAttribute('href', pin.dataset.teamUrl);

      document.querySelectorAll<HTMLElement>('[data-pin]').forEach((b) => {
        const active = b.dataset.pin === code;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      document.querySelectorAll<HTMLElement>('.listitem').forEach((b) => {
        const active = b.dataset.code === code;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      setEmpty(false);
    };

    document.addEventListener('click', (ev) => {
      const target = (ev.target as HTMLElement).closest<HTMLElement>('[data-pin],.listitem');
      if (!target) return;
      const code = target.dataset.pin || target.dataset.code;
      if (code) select(code);
    });

    if (current) select(current);

    /* Network-only search + region filtering */
    const search = document.querySelector<HTMLInputElement>('#netsearch');
    const regionSel = document.querySelector<HTMLSelectElement>('#netregion');
    const list = document.querySelector<HTMLElement>('#netlist');
    const count = document.querySelector<HTMLElement>('#netcount');
    if (search && regionSel && list && count) {
      const update = () => {
        const q = search.value.toLowerCase().trim();
        const r = regionSel.value;
        const visible = pins.filter(
          (p) =>
            (!r || p.dataset.region === r) &&
            `${p.dataset.name || ''} ${p.dataset.code || ''}`.toLowerCase().includes(q)
        );
        const codes = visible.map((p) => p.dataset.code || '');
        pins.forEach((p) => p.classList.toggle('hidden', !codes.includes(p.dataset.code || '')));
        const unit =
          codes.length === 1
            ? card.dataset.i18nConnectionsOne || card.dataset.i18nConnections || 'country connection'
            : card.dataset.i18nConnections || 'country connections';
        count.textContent = `${codes.length} ${unit}`;
        if (!codes.length) {
          list.innerHTML = '';
          setEmpty(true);
          return;
        }
        list.innerHTML = visible
          .map(
            (p) =>
              `<button class="listitem${p.dataset.code === current ? ' active' : ''}" data-code="${p.dataset.code}" aria-pressed="${p.dataset.code === current}"><span class="cc">${p.dataset.code}</span><span>${p.dataset.name || ''}<small>${p.dataset.region || ''}</small></span><span class="arr">→</span></button>`
          )
          .join('');
        if (!codes.includes(current)) select(codes[0]);
      };
      search.addEventListener('input', update);
      regionSel.addEventListener('change', update);
      update();
    }
  });

  /* ---------------- Country Teams directory ---------------- */
  const grid = document.querySelector<HTMLElement>('#teamgrid');
  if (grid) {
    const cards = Array.from(grid.querySelectorAll<HTMLElement>('.country')) as HTMLElement[];
    const search = document.querySelector<HTMLInputElement>('#teamsearch');
    const regionSel = document.querySelector<HTMLSelectElement>('#teamregion');
    const clear = document.querySelector<HTMLElement>('#teamclear');
    const count = document.querySelector<HTMLElement>('#teamcount');
    const emptyState = grid.querySelector<HTMLElement>('.empty-state');

    const update = () => {
      const q = (search?.value || '').toLowerCase().trim();
      const r = regionSel?.value || '';
      let shown = 0;
      cards.forEach((c) => {
        const ok = (!r || c.dataset.region === r) && (c.dataset.search || '').includes(q);
        c.classList.toggle('hidden', !ok);
        if (ok) shown++;
      });
      if (count) {
        const tpl = count.dataset.tpl || 'Showing {n} of {t} country networks';
        count.textContent = tpl.replace('{n}', String(shown)).replace('{t}', String(cards.length));
      }
      if (emptyState) emptyState.classList.toggle('hidden', shown > 0);
    };

    search?.addEventListener('input', update);
    regionSel?.addEventListener('change', update);
    clear?.addEventListener('click', () => {
      if (search) search.value = '';
      if (regionSel) regionSel.value = '';
      update();
      search?.focus();
    });

    const params = new URLSearchParams(location.search);
    const country = params.get('country');
    if (country && search) {
      const match = cards.find(
        (x) =>
          x.dataset.code === country.toUpperCase() ||
          (x.dataset.name || '').toLowerCase() === country.toLowerCase() ||
          (x.dataset.name || '').toLowerCase().includes(country.toLowerCase())
      );
      if (match) search.value = match.dataset.name || match.dataset.code || '';
    }
    update();
  }
});

/* ---------------- Contact form — prepare a mail draft, never send ------------- */
v7Ready(() => {
  const form = document.querySelector<HTMLFormElement>('#contactform');
  if (!form) return;

  const d = form.dataset;
  const typeSel = form.querySelector<HTMLSelectElement>('#topic');
  const senderEl = form.querySelector<HTMLInputElement>('#sender');
  const mailEl = form.querySelector<HTMLInputElement>('#email');
  const subjectEl = form.querySelector<HTMLInputElement>('#subject');
  const msgEl = form.querySelector<HTMLTextAreaElement>('#message');
  const status = form.querySelector<HTMLElement>('#status');
  const recipient = form.querySelector<HTMLElement>('#recipient');
  const copyBtn = form.querySelector<HTMLButtonElement>('#copy');
  if (!typeSel || !senderEl || !subjectEl || !msgEl) return;

  const emailFor = () =>
    typeSel.value === 'partnership' ? d.partnershipEmail || '' : d.generalEmail || '';
  const defaultSubject = () =>
    typeSel.value === 'partnership' ? d.subjectPartnership || '' : d.subjectGeneral || '';
  const setStatus = (text: string) => {
    if (status) status.textContent = text;
  };
  const syncRecipient = () => {
    if (recipient) recipient.textContent = (d.mailtoTpl || 'To: {email}').replace('{email}', emailFor());
  };

  /* Arriving from ?topic= / ?area= / ?country= links fills the form in place. */
  const params = new URLSearchParams(location.search);
  const topic = (params.get('topic') || '').toLowerCase();
  if (topic === 'partnership') typeSel.value = 'partnership';
  else if (topic === 'general') typeSel.value = 'general';
  const area = params.get('area');
  const country = params.get('country');
  if (area) subjectEl.value = area;
  else if (country) subjectEl.value = `${d.countryPrefix || 'Country team — '}${country}`;
  else subjectEl.value = defaultSubject();
  syncRecipient();

  typeSel.addEventListener('change', () => {
    const defaults = [d.subjectGeneral || '', d.subjectPartnership || ''];
    if (!subjectEl.value.trim() || defaults.includes(subjectEl.value.trim())) subjectEl.value = defaultSubject();
    syncRecipient();
    setStatus('');
  });

  const buildDraft = () =>
    [
      `${d.senderLabel || 'Name / organisation'}: ${senderEl.value.trim()}`,
      mailEl?.value.trim() ? `${d.emailLabel || 'Email'}: ${mailEl.value.trim()}` : '',
      `${d.typeLabel || 'Enquiry type'}: ${typeSel.options[typeSel.selectedIndex]?.text || ''}`,
      '',
      msgEl.value.trim(),
    ]
      .filter((line, idx) => idx !== 1 || line)
      .join('\n');

  const validate = () => {
    if (!senderEl.value.trim()) return d.reqSender || 'Please enter your name or organisation.';
    if (mailEl && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mailEl.value.trim())) return d.reqEmail || 'Please enter a valid email address.';
    if (!msgEl.value.trim()) return d.reqMessage || 'Please tell us what you would like to discuss.';
    return '';
  };

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const error = validate();
    if (error) {
      setStatus(error);
      return;
    }
    const subject = subjectEl.value.trim() || defaultSubject();
    window.location.href = `mailto:${emailFor()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(buildDraft())}`;
    setStatus(d.ready || '');
  });

  copyBtn?.addEventListener('click', async () => {
    const error = validate();
    if (error) {
      setStatus(error);
      return;
    }
    const text = `To: ${emailFor()}\nSubject: ${subjectEl.value.trim() || defaultSubject()}\n\n${buildDraft()}`;
    try {
      await navigator.clipboard.writeText(text);
      setStatus(d.copied || '');
    } catch {
      setStatus(d.copyFail || '');
      msgEl.focus();
      msgEl.select();
    }
  });
});
