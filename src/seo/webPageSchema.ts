import { psychologyPages, topicForPath } from './publicContent';

const origin = 'https://www.health-hera.com';

export function patientPageSchema(path: string, profileName?: string, jobTitle?: string) {
  const url = origin + path;
  const context = 'https://schema.org';
  if (path === '/') return { '@context': context, '@type': 'Organization', name: 'HERA', url };
  if (path === '/especialistas' || /^\/especialistas\?page=\d+$/.test(path)) {
    return { '@context': context, '@type': 'CollectionPage', name: 'Directorio de especialistas', url };
  }
  const topic = topicForPath(path);
  const name = topic ? psychologyPages[topic].label : profileName;
  if (!name || (!topic && !path.startsWith('/especialista/'))) return;
  return {
    '@context': context, '@type': topic ? 'CollectionPage' : 'ProfilePage', name, url,
    ...(!topic && { mainEntity: { '@type': 'Person', name, jobTitle, url } }),
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Inicio', item: origin + '/' },
        { '@type': 'ListItem', position: 2, name: 'Psicólogos/as', item: origin + '/especialistas' },
        { '@type': 'ListItem', position: 3, name, item: url },
      ],
    },
  };
}

export function schemaScript(schema: object | undefined): string {
  return schema ? `<script id="hera-page-schema" type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>` : '';
}

export function webPageSchema(title: string, description: string, canonical: string) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: title,
    description,
    url: canonical,
    inLanguage: "es",
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Inicio", item: "https://www.health-hera.com/" },
        { "@type": "ListItem", position: 2, name: title, item: canonical },
      ],
    },
  };
}
