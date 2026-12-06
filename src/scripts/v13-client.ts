/**
 * V13 client interactions.
 *
 * Two behaviours only — both are progressive enhancements, so the page is
 * complete and readable without JavaScript:
 *   1. header state: transparent on top, white glass + soft shadow once scrolled
 *   2. section reveal: cards fade/rise in once, staggered, on first view
 *
 * Everything is skipped when the visitor asks for reduced motion.
 */

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if (reduceMotion) {
  document.documentElement.classList.add('v13-no-motion');
}

/* ------------------------------------------------------------ header state */
const header = document.querySelector('.header');
if (header) {
  let ticking = false;
  const sync = () => {
    header.classList.toggle('is-scrolled', window.scrollY > 8);
    ticking = false;
  };
  sync();
  window.addEventListener(
    'scroll',
    () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(sync);
    },
    { passive: true }
  );
}

/* --------------------------------------------------------- section reveal */
const REVEAL_SELECTOR = [
  '.hero-copy',
  '.hero-art',
  '.metric',
  '.section-top',
  '.lead',
  '.v10-path',
  '.v121-band-row > li',
  '.v11-action-card',
  '.v11-ai-inner > *',
  '.v121-eco-inner > *',
  '.v9-map-overview',
  '.v9-net-card',
  '.v9-country',
  '.topic',
  '.editorial-card',
  '.agenda-card',
  '.partner-card',
  '.flow-item',
  '.timeline-item',
  '.v10-case',
  '.contactbox',
  '.contactform',
  '.faq-grid details',
  '.cta-band .wrap > *',
].join(',');

if (!reduceMotion && 'IntersectionObserver' in window) {
  const targets = Array.from(document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR));
  // Stagger siblings inside the same parent so grids cascade instead of popping.
  const seen = new Map<Element, number>();

  targets.forEach((el) => {
    // Never hide content that is already in the first screen — it would flash.
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.9) return;

    const parent = el.parentElement ?? document.body;
    const index = seen.get(parent) ?? 0;
    seen.set(parent, index + 1);
    el.style.setProperty('--v13-delay', `${Math.min(index, 4) * 70}ms`);
    el.classList.add('v13-reveal');
  });

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
  );

  document.querySelectorAll('.v13-reveal').forEach((el) => observer.observe(el));
}
