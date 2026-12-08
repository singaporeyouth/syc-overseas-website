/**
 * V15 content runtime.
 *
 * Source of truth: the five-language V15 delivery content files copied from
 * SYC_V15_国际组织品牌叙事与全站设计交付包 (uuid: content/content.{lang}.json).
 * V15 is a design + condensed-copy layer: it does not re-verify any historical
 * claim, it only re-presents published material. Country data and member
 * publishing rules deliberately continue to come from the V9/V10 data layer so
 * that approved-member auditing (approved / consent / isDemo / approvalRef)
 * stays in a single place.
 */
import en from '../content/v15/en.json';
import zh from '../content/v15/zh.json';
import fr from '../content/v15/fr.json';
import de from '../content/v15/de.json';
import ru from '../content/v15/ru.json';

export type V15Lang = 'en' | 'zh' | 'fr' | 'de' | 'ru';
export type V15Any = any;

const CONTENT: Record<V15Lang, V15Any> = { en, zh, fr, de, ru };

export const V15_LANGS: V15Lang[] = ['en', 'zh', 'fr', 'de', 'ru'];

export const V15_LANG_LABELS: Record<V15Lang, string> = {
  en: 'English',
  zh: '中文',
  fr: 'Français',
  de: 'Deutsch',
  ru: 'Русский',
};

/** Eight public pages in V15 order. `teams` maps to the existing /people/ URL. */
export const V15_PAGE_ROUTES: Record<string, string> = {
  home: '/',
  about: '/about/',
  network: '/network/',
  teams: '/people/',
  ai: '/ai/',
  work: '/impact/',
  partners: '/partnerships/',
  contact: '/contact/',
};

export function asV15Lang(lang: string): V15Lang {
  return (V15_LANGS as string[]).includes(lang) ? (lang as V15Lang) : 'en';
}

export function getV15(lang: string): V15Any {
  return CONTENT[asV15Lang(lang)];
}

/** Localise an internal path while preserving query string and hash. */
export function v15Href(lang: string, href?: string | null): string {
  if (!href) return '#';
  if (/^(https?:|mailto:|tel:|#)/.test(href)) return href;
  if (!href.startsWith('/')) return href;
  const code = asV15Lang(lang);
  if (code === 'en') return href;
  return '/' + code + href;
}

export function v15External(href?: string | null): boolean {
  return !!href && /^https?:/.test(href);
}

/** UI string with English fallback (prototype parity). */
export function ui(content: V15Any, key: string): string {
  const value = content?.shared?.ui?.[key];
  if (typeof value === 'string' && value) return value;
  return (en.shared.ui as Record<string, string>)[key] ?? key;
}

/** V15 design-layer copy (condensed headline layer). */
export function v15(content: V15Any, key: string): string {
  const value = content?.v15?.[key];
  if (typeof value === 'string' && value) return value;
  return (en as V15Any).v15[key] ?? '';
}

export function fmt(template: string, vars: Record<string, string | number>): string {
  return String(template).replace(/\{(\w+)\}/g, (_m, key) => String(vars[key] ?? ''));
}

export function sect(content: V15Any, page: string, id: string): V15Any {
  const list = content?.pages?.[page]?.sections;
  if (!Array.isArray(list)) return {};
  return list.find((s: V15Any) => s.id === id) ?? {};
}

export function dataset(content: V15Any, key: string): V15Any {
  return content?.datasets?.[key];
}

export function ctaLink(lang: string, cta?: V15Any | null) {
  if (!cta) return null;
  return {
    label: String(cta.label ?? ''),
    href: v15Href(lang, cta.href),
    external: v15External(cta.href),
  };
}

export function pageSeoTitle(content: V15Any, page: string): string {
  return String(content?.pages?.[page]?.seo?.title ?? 'Singapore Youth Community');
}

export function pageSeoDescription(content: V15Any, page: string): string {
  return String(content?.pages?.[page]?.seo?.description ?? '');
}

/** Story order is fixed by the delivery package: Qiandao, Brussels, opportunities. */
export const V15_STORY_ART: Record<string, string> = {
  qiandao: '/assets/v15/qiandao.svg',
  brussels: '/assets/v15/brussels.svg',
  opportunities: '/assets/v15/opportunity.svg',
};

export function storyArt(id: string): string {
  return V15_STORY_ART[id] ?? V15_STORY_ART.qiandao;
}
