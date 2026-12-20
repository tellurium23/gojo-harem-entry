import { articlePath } from './links.mjs';

const hosts = ['primary', 'standby'];
const statusUrl = 'https://raw.githubusercontent.com/tellurium23/gojo-harem-entry/availability/status.json';
const message = document.getElementById('status');
const path = articlePath(location.search, location.hash);
let leaving = false;
addEventListener('pagehide', () => { leaving = true; });
document.querySelector('nav').addEventListener('click', () => { leaving = true; });

async function readReport() {
  try {
    const response = await fetch(statusUrl, {
      credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) return null;
    const data = await response.json();
    const age = Date.now() - Date.parse(data.checkedAt);
    if (!(age >= -300000 && age <= 24 * 3600000) ||
        hosts.some(key => typeof data[key] !== 'boolean')) return null;
    return data;
  } catch { return null; }
}

function canOpen(link) {
  // A suspended deployment returns an error page. Loading a tiny site logo also works across origins.
  const imageUrl = new URL('/_next/image', link.href);
  imageUrl.search = new URLSearchParams({url: '/logo.png', w: '32', q: '75', visit: String(Date.now())});
  return new Promise(resolve => {
    const image = new Image();
    const timer = setTimeout(() => finish(false), 5500);
    function finish(ok) {
      clearTimeout(timer);
      image.onload = image.onerror = null;
      resolve(ok);
    }
    image.referrerPolicy = 'no-referrer';
    image.onload = () => finish(image.naturalWidth === 32 && image.naturalHeight > 0);
    image.onerror = () => finish(false);
    image.src = imageUrl.href;
  });
}

async function openSite() {
  if (path === null) {
    message.textContent = '記事のリンクが正しくありません。URLを確認するか、下のボタンからホームを開いてください。';
    return;
  }
  if (path !== '/home') {
    document.querySelector('h1').textContent = '五条ハーレムの記事';
    document.getElementById('explanation').textContent = '本家を優先し、停止中は公開中の避難用サイトで同じ記事を開きます。';
    for (const key of hosts) {
      const link = document.getElementById(key);
      link.href = new URL(path, link.origin).href;
      link.textContent = key === 'primary' ? '本家で記事を開く' : '避難用で記事を開く';
    }
  }
  message.textContent = 'サイトの応答を確認しています…';
  const report = await readReport();
  for (const key of hosts) {
    if (leaving) return;
    // A cached logo alone cannot overrule a known database outage.
    if (report?.[key] === false) continue;
    const link = document.getElementById(key);
    if (await canOpen(link)) {
      if (!leaving) location.replace(link.href);
      return;
    }
  }
  message.textContent = '両方のサイトの稼働を確認できませんでした。時間をおいて開き直すか、下のリンクからお試しください。';
  document.getElementById('retry').hidden = false;
}
document.getElementById('retry').addEventListener('click', () => location.reload());
openSite();
