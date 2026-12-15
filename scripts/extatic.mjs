import { readFile } from 'node:fs/promises';

const appSlug = 'hey-mr-dj';
const token = process.env.EXTATIC_TOKEN;
const mcpUrl = 'https://app.extatic.io/mcp';
let requestId = 0;

async function call(name, args = {}) {
  const response = await fetch(mcpUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
    },
    redirect: 'error',
    signal: AbortSignal.timeout(25_000),
    body: JSON.stringify({
      jsonrpc: '2.0', id: ++requestId, method: 'tools/call', params: { name, arguments: args },
    }),
  }).catch((error) => {
    throw new Error(`${name}: Extatic MCP connection failed (${error.cause?.code ?? error.name}).`);
  });

  if (!response.ok) throw new Error(`${name}: Extatic MCP returned HTTP ${response.status}.`);
  const body = await response.text();
  const lines = response.headers.get('content-type')?.includes('text/event-stream')
    ? body.split(/\r?\n/).filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trim())
    : [body];
  const message = lines.map((line) => JSON.parse(line)).find((entry) => entry.id === requestId);
  const result = message?.result;
  if (!result || result.isError) {
    const reason = name.includes('webhook') ? '' : (result?.content?.[0]?.text ?? message?.error?.message);
    throw new Error(`${name}: Extatic MCP rejected the request.${reason ? ` ${reason}` : ''}`);
  }
  // Extatic represents object lists as individual JSON text blocks in MCP content.
  const data = result.structuredContent ?? result.content?.map((block) => JSON.parse(block.text));
  return data;
}

function list(data) {
  if (Array.isArray(data)) return data.flat();
  if (Array.isArray(data?.result)) return data.result;
  throw new Error('Extatic MCP returned an unexpected list.');
}

async function seed() {
  const apps = list(await call('list_apps'));
  if (!apps.some((app) => app.slug === appSlug)) {
    await call('create_app', { name: 'Hey Mr. DJ', slug: appSlug });
  }
  const result = await call('get_app', { app_slug: appSlug });
  const app = Array.isArray(result) ? result[0] : (result.result ?? result);
  const api = app.client_api_base_url ?? app.client_api_base;
  const collections = list(await call('list_collections', { app_slug: appSlug }));
  const groups = JSON.parse(await readFile(new URL('../cms/seed.json', import.meta.url), 'utf8'));

  for (const [slug, group] of Object.entries(groups)) {
    const context = { app_slug: appSlug };
    if (!collections.some((collection) => collection.slug === slug)) {
      await call('create_collection', {
        ...context, slug, name: group.name, schema: group.schema,
        read_access: 'public', title_field: 'title',
      });
    }
    const collection = { ...context, collection_slug: slug };
    const result = await call('list_items', { ...collection, page_size: 100 });
    const page = Array.isArray(result) ? result[0] : (result.result ?? result);
    if (!Array.isArray(page.items) || page.total !== page.items.length) {
      throw new Error(`Unexpected item list in ${slug}. Check Extatic before retrying.`);
    }
    const key = slug === 'pages' ? 'slug' : 'position';
    for (const data of group.items) {
      const exists = slug === 'site-settings'
        ? page.items.length > 0
        : page.items.some((item) => item.data[key] === data[key]);
      if (!exists) await call('create_item', { ...collection, data });
    }
    console.log(`Seeded ${slug}.`);
  }
  console.log(`App: https://app.extatic.io/apps/${appSlug}`);
  console.log(`Public ID: ${app.public_id}`);
  console.log(`Client API: ${api ?? `https://app.extatic.io/api/${app.public_id}`}`);
  console.log(`State: ${app.state}`);
}

async function configureHook() {
  const url = new URL(process.env.CLOUDFLARE_DEPLOY_HOOK_URL || 'https://example.invalid/');
  if (url.origin !== 'https://api.cloudflare.com' || url.username || url.password || url.search || url.hash ||
      !/^\/client\/v4\/workers\/builds\/deploy_hooks\/[a-zA-Z0-9_-]+$/.test(url.pathname)) {
    throw new Error('Set CLOUDFLARE_DEPLOY_HOOK_URL to the Cloudflare Workers Deploy Hook URL.');
  }
  const args = {
    url: url.href,
    events: ['item.created', 'item.updated', 'item.deleted', 'manual.triggered'],
    trigger_label: 'Deploy site',
    url_is_secret: true,
  };
  const context = { app_slug: appSlug };
  const hooks = list(await call('list_webhooks', context));
  const hook = hooks.find((entry) => entry.trigger_label === args.trigger_label);
  if (hook) {
    await call('update_webhook', { ...context, webhook_id: hook.id, changes: { ...args, is_active: true } });
  } else {
    await call('create_webhook', { ...context, ...args });
  }
  console.log('Configured the Extatic content webhook and Deploy site button.');
}

try {
  if (!token) throw new Error('Set EXTATIC_TOKEN to a write-enabled Extatic MCP token.');
  if (process.argv[2] === 'seed') await seed();
  else if (process.argv[2] === 'hook') await configureHook();
  else throw new Error('Use the seed or hook command.');
} catch (error) {
  const message = error instanceof TypeError ? 'Invalid input or response. Check the environment and Extatic configuration.' : error.message;
  console.error(message);
  process.exitCode = 1;
}
