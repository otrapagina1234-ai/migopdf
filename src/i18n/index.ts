import { EU_TRANSLATIONS } from './translations_eu';
import { WORLD_TRANSLATIONS } from './translations_world';
import type { LangCode, TranslationStrings } from './types';

export * from './types';

export const TRANSLATIONS: Record<LangCode, TranslationStrings> = {
  ...EU_TRANSLATIONS,
  ...WORLD_TRANSLATIONS,
};

const VALID_CODES = new Set<string>([
  'es',
  'en',
  'fr',
  'de',
  'it',
  'pt',
  'nl',
  'sv',
  'pl',
  'ro',
  'bg',
  'tr',
  'ru',
  'ja',
  'ko',
  'zh',
]);

export function detectBrowserLanguage(): LangCode {
  if (typeof navigator === 'undefined') return 'es';
  const candidates = [...(navigator.languages || []), navigator.language || 'es'];
  for (const raw of candidates) {
    const base = raw.toLowerCase().split('-')[0];
    if (VALID_CODES.has(base)) {
      return base as LangCode;
    }
  }
  return 'en';
}
