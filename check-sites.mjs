import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';

const sites = {primary: 'https://gojo-media-site.vercel.app', standby: 'https://168.110.42.16'};
const references = ['0cc4aae0-6901-4a34-bce6-a2f11e4f0730', 'quest-tdr22-shogi10-mtvo1jpftmnb'];
const statusUrl = 'https://raw.githubusercontent.com/tellurium23/gojo-harem-entry/availability/status.json';

async function readArticle(origin, reference) {
  const response = await fetch(new URL('/api/posts/' + reference, origin), {
    redirect: 'error', signal: AbortSignal.timeout(9000), headers: {accept: 'application/json'},
  });
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
    await response.body?.cancel();
    return [401, 403, 404, 410].includes(response.status) ? 'missing' : 'unavailable';
  }
  const {post} = await response.json();
  return post?.id === reference && typeof post.html === 'string' && post.html.trim() ? 'ready' : 'unavailable';
}

async function check(key, origin) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      for (const reference of references) {
        const result = await readArticle(origin, reference);
        if (result === 'ready') return true;
        if (result !== 'missing') break;
      }
    } catch { /* Retry an unavailable connection. */ }
  }
  console.log(key + ' could not serve the reference article');
  return false;
}

const results = await Promise.all(Object.entries(sites).map(async ([key, origin]) => [key, await check(key, origin)]));
const report = {checkedAt: new Date().toISOString(), ...Object.fromEntries(results)};
const previous = await fetch(statusUrl, {signal: AbortSignal.timeout(8000)})
  .then(r => r.ok ? r.json() : null).catch(() => null);
// Publish on a change or twice daily. Unchanged checks never redeploy the entrance.
const changed = process.env.REFRESH_REPORT === 'true' || !previous || Object.keys(sites).some(k => previous[k] !== report[k]) ||
  !(Date.now() - Date.parse(previous.checkedAt) < 12 * 3600000);
console.log(JSON.stringify(report));
if (process.argv.includes('--require-primary')) assert.ok(report.primary, 'Vercel has not resumed serving the article');
if (process.argv.includes('--report') && changed) await writeFile('status.json', JSON.stringify(report) + '\n');
