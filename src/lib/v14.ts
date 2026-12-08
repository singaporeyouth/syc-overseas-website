/**
 * V14 content runtime — "lively / community-first" storytelling layer.
 *
 * The V14 delivery pack adds storytelling modules (community mosaic, global pulse,
 * community voices, moments, partner mosaic) on top of the existing V13 site. Their
 * copy is not part of the V10/V12 content tree: it lives in
 * `src/content/v14/lively.json` so the new modules never fork the editorial source of
 * truth and never leak English into a localised page.
 *
 * Structural page order still comes from content/v10 (+v12 locales) `pages.*.sections`;
 * this file only supplies strings for the new `v14-*` section kinds.
 */
import livelyRaw from '../content/v14/lively.json';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type V14Any = any;

export type V14Lang = 'en' | 'zh' | 'fr' | 'de' | 'ru';

const LOCALES = livelyRaw as unknown as Record<string, V14Any>;

export function getV14(lang: V14Lang): V14Any {
  return LOCALES[lang] ?? LOCALES.en;
}

/** 800/1200/1600 responsive set for the existing V11 photography bank. */
export function v14ImgSet(file: string): string {
  const base = String(file).replace(/\.jpe?g$/i, '');
  return `/assets/v11/${base}-800.jpg 800w, /assets/v11/${base}-1200.jpg 1200w, /assets/v11/${file} 1600w`;
}

export const V14_IMG_SIZES = '(max-width: 700px) 92vw, (max-width: 1100px) 46vw, 560px';
