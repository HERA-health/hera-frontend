import type flags from '../assets/language-flags/flags.json';

export const languageFlags: Record<string, keyof typeof flags> = {
  spanish: 'es', english: 'gb', catalan: 'es-ct', french: 'fr', german: 'de', portuguese: 'pt',
  galician: 'es-ga', basque: 'es-pv', italian: 'it', romanian: 'ro', ukrainian: 'ua', russian: 'ru',
  polish: 'pl', dutch: 'nl', swedish: 'se', norwegian: 'no', danish: 'dk', finnish: 'fi', greek: 'gr',
  turkish: 'tr', hebrew: 'il', persian: 'ir', urdu: 'pk', hindi: 'in', bengali: 'bd', mandarin: 'cn',
  cantonese: 'hk', japanese: 'jp', korean: 'kr', vietnamese: 'vn', tagalog: 'ph',
};
