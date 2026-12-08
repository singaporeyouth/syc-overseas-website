/**
 * V14 client interactions — storytelling layer only.
 *
 * Progressive enhancement, same contract as v13-client: the page renders and reads
 * completely without JavaScript.
 *   1. staggered reveal for the new V14 blocks (data-v14-reveal)
 *   2. moments strip: drag / horizontal scroll affordance on narrow screens
 *
 * All animation is skipped under prefers-reduced-motion; the blocks are shown
 * immediately in that case (and in browsers without IntersectionObserver).
 */

export {};

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* --------------------------------------------------------------- reveal */
const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-v14-reveal]'));

if (reduceMotion || !('IntersectionObserver' in window)) {
  document.documentElement.classList.add('v14-page-ready');
  targets.forEach((el) => el.classList.add('is-revealed'));
} else {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-revealed');
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: '0px 0px -6% 0px', threshold: 0.06 }
  );

  // Anything already inside (or above) the first screen stays visible — no entry flash.
  targets.forEach((el) => {
    if (el.getBoundingClientRect().top <= window.innerHeight * 0.92) el.classList.add('is-revealed');
    else observer.observe(el);
  });
}

/* --------------------------------------------------------- moments strip */
// Phones get a snapped, swipeable photo strip. Mark it so the stylesheet only
// enables the scroll affordance once the strip is actually live.
document.querySelectorAll<HTMLElement>('.v14-moment-row').forEach((row) => {
  if (row.scrollWidth > row.clientWidth + 8) row.dataset.scrollable = 'true';
});
