export const routes = {
  home: '/',
  services: '/services/',
  about: '/about/',
  contact: '/contact/',
} as const;

type PageSlug = keyof typeof routes;

type Page = {
  slug: PageSlug;
  title: string;
  eyebrow: string;
  intro: string;
  seo_title: string;
  seo_description: string;
  section_heading: string;
  section_intro: string;
  detail_heading: string;
  detail: string;
};

type Service = {
  title: string;
  description: string;
  detail: string;
  position: number;
};

export type Settings = {
  title: string;
  tagline: string;
  service_area: string;
  email: string;
  contact_notice: string;
  cta: string;
  hero_alt: string;
  services_cta: string;
};

function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Extatic returned an invalid object.');
  }
  return value as Record<string, unknown>;
}

function requireText(data: Record<string, unknown>, fields: string[], collection: string) {
  for (const field of fields) {
    if (typeof data[field] !== 'string' || !data[field].trim()) {
      throw new Error(`Extatic ${collection} item is missing valid text for "${field}".`);
    }
  }
}

async function listItems(collection: string) {
  const endpoint = import.meta.env.EXTATIC_API;
  if (!endpoint) throw new Error('Set EXTATIC_API to the app’s Client API base URL before building.');
  const base = new URL(endpoint);
  const key = import.meta.env.EXTATIC_SECRET_KEY;
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash) {
    throw new Error('EXTATIC_API must be an HTTPS Client API base URL.');
  }

  const items: Record<string, unknown>[] = [];
  const pageSize = 100;
  for (let page = 1; ; page++) {
    const url = new URL(base);
    url.pathname = `${base.pathname.replace(/\/$/, '')}/collections/${collection}/items`;
    url.search = new URLSearchParams({ page: String(page), page_size: String(pageSize) }).toString();

    const response = await fetch(url, {
      headers: key ? { 'X-Extatic-Secret-Key': key } : {},
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    }).catch((cause) => {
      throw new Error(`Could not reach Extatic for ${collection}, page ${page}.`, { cause });
    });
    if (!response.ok) {
      throw new Error(`Extatic returned HTTP ${response.status} for ${collection}, page ${page}.`);
    }

    const result = record(await response.json());
    const { items: batch, total } = result;
    if (!Array.isArray(batch) || typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0) {
      throw new Error(`Extatic returned an invalid list for ${collection}.`);
    }
    items.push(...batch.map((item) => record(record(item).data)));
    if (items.length >= total) return items;
    if (batch.length !== pageSize) {
      throw new Error(`Extatic returned an incomplete list for ${collection}. Retry the build.`);
    }
  }
}

async function loadSite() {
  const [pageItems, serviceItems, settingsItems] = await Promise.all([
    listItems('pages'),
    listItems('services'),
    listItems('site-settings'),
  ]);

  const pages = new Map<PageSlug, Page>();
  for (const item of pageItems) {
    requireText(item, [
      'slug', 'title', 'eyebrow', 'intro', 'seo_title', 'seo_description', 'section_heading',
      'section_intro', 'detail_heading', 'detail',
    ], 'pages');
    if (typeof item.slug !== 'string' || !Object.hasOwn(routes, item.slug)) {
      throw new Error('Extatic pages contains an unrecognized route slug.');
    }
    const page = item as Page;
    if (pages.has(page.slug)) throw new Error(`Extatic has duplicate pages for "${page.slug}".`);
    pages.set(page.slug, page);
  }
  for (const slug of Object.keys(routes) as PageSlug[]) {
    if (!pages.has(slug)) throw new Error(`Extatic is missing the "${slug}" page.`);
  }

  if (serviceItems.length === 0) throw new Error('Extatic needs at least one service.');
  const services = serviceItems.map((item) => {
    requireText(item, ['title', 'description', 'detail'], 'services');
    if (typeof item.position !== 'number' || !Number.isInteger(item.position) || item.position < 1) {
      throw new Error('Each Extatic service needs a positive integer position.');
    }
    return item as Service;
  }).sort((a, b) => a.position - b.position || a.title.localeCompare(b.title, 'en'));

  if (settingsItems.length !== 1) throw new Error('Extatic needs exactly one site settings item.');
  const [settingsItem] = settingsItems;
  requireText(settingsItem, [
    'title', 'tagline', 'service_area', 'email', 'contact_notice', 'cta', 'hero_alt', 'services_cta',
  ], 'site-settings');
  const settings = settingsItem as Settings;
  if (!/^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(settings.email)) {
    throw new Error('Extatic site settings must include a valid email address.');
  }
  return { pages, services, settings };
}

let content: ReturnType<typeof loadSite> | undefined;
export function getSite() {
  if (import.meta.env.DEV) return loadSite();
  return content ??= loadSite();
}
