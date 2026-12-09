interface LanguageInfo {
  code: string
  label: string
}

const LANGUAGE_ALIASES: Record<string, LanguageInfo> = {
  en: { code: 'EN', label: 'Anglais' },
  eng: { code: 'EN', label: 'Anglais' },
  english: { code: 'EN', label: 'Anglais' },
  anglais: { code: 'EN', label: 'Anglais' },
  fr: { code: 'FR', label: 'Français' },
  fra: { code: 'FR', label: 'Français' },
  fre: { code: 'FR', label: 'Français' },
  french: { code: 'FR', label: 'Français' },
  français: { code: 'FR', label: 'Français' },
  francais: { code: 'FR', label: 'Français' },
  es: { code: 'ES', label: 'Espagnol' },
  spa: { code: 'ES', label: 'Espagnol' },
  spanish: { code: 'ES', label: 'Espagnol' },
  espagnol: { code: 'ES', label: 'Espagnol' },
  de: { code: 'DE', label: 'Allemand' },
  deu: { code: 'DE', label: 'Allemand' },
  ger: { code: 'DE', label: 'Allemand' },
  german: { code: 'DE', label: 'Allemand' },
  allemand: { code: 'DE', label: 'Allemand' },
  it: { code: 'IT', label: 'Italien' },
  ita: { code: 'IT', label: 'Italien' },
  italian: { code: 'IT', label: 'Italien' },
  italien: { code: 'IT', label: 'Italien' },
  pt: { code: 'PT', label: 'Portugais' },
  por: { code: 'PT', label: 'Portugais' },
  portuguese: { code: 'PT', label: 'Portugais' },
  portugais: { code: 'PT', label: 'Portugais' },
  ja: { code: 'JA', label: 'Japonais' },
  jpn: { code: 'JA', label: 'Japonais' },
  japanese: { code: 'JA', label: 'Japonais' },
  japonais: { code: 'JA', label: 'Japonais' },
  zh: { code: 'ZH', label: 'Chinois' },
  zho: { code: 'ZH', label: 'Chinois' },
  chi: { code: 'ZH', label: 'Chinois' },
  chinese: { code: 'ZH', label: 'Chinois' },
  chinois: { code: 'ZH', label: 'Chinois' },
  unknown: { code: '??', label: 'Inconnue' },
  inconnu: { code: '??', label: 'Inconnue' },
  inconnue: { code: '??', label: 'Inconnue' },
}

function normalizeLanguage(value: string): string {
  return value.trim().toLowerCase()
}

export function toLanguageCode(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return '??'
  return (
    LANGUAGE_ALIASES[normalizeLanguage(trimmed)]?.code ??
    trimmed.slice(0, 2).toUpperCase()
  )
}

export function toLanguageLabel(value: string): string {
  return (
    LANGUAGE_ALIASES[normalizeLanguage(value)]?.label ??
    (value.trim() || 'Inconnue')
  )
}
