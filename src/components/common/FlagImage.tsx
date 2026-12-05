import React from 'react';
import { Image } from 'react-native';
import { SvgXml } from 'react-native-svg';
import flags from '../../assets/language-flags/flags.json';
import countryFlags from '../../assets/language-flags/countryFlags.json';

const artwork: Readonly<Record<string, string>> = flags;
const thumbnails: Readonly<Record<string, string>> = countryFlags;

export default function FlagImage({ code }: { code: string }) {
  const xml = artwork[code];
  if (xml) return <SvgXml xml={xml} width={24} height={18} />;
  const uri = thumbnails[code];
  return uri ? <Image accessible={false} source={{ uri }} style={{ width: 24, height: 18 }} /> : null;
}
