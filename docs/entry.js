const hosts = ['primary', 'standby'];
const statusUrl = 'https://raw.githubusercontent.com/tellurium23/gojo-harem-entry/availability/status.json';
const message = document.getElementById('status');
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
  message.textContent = 'サイトの応答を確認しています…';
  const report = await readReport();
  for (const key of hosts) {
    if (leaving) return;
    if (report?.[key] === false) continue;
    const link = document.getElementById(key);
    if (await canOpen(link)) {
      if (!leaving) location.replace(link.href);
      return;
    }
  }
  message.textContent = '両方のサイトの稼働を確認できませんでした。時間をおいて開き直すか、下のリンクからお試しください。';
}
openSite();
