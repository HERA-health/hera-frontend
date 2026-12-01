import React from 'react';
import { SvgXml } from 'react-native-svg';
import flags from '../../assets/language-flags/flags.json';

const artwork: Readonly<Record<string, string>> = flags;

export default function FlagImage({ code }: { code: string }) {
  const xml = artwork[code];
  return xml ? <SvgXml xml={xml} width={24} height={18} /> : null;
}
