const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createServer} = require('node:http');
const {readFile} = require('node:fs/promises');
const {join} = require('node:path');
const {chromium} = require('playwright');

test('the official entry and both direct links are available without JavaScript', async () => {
  const html = await readFile(join(__dirname,'docs','index.html'),'utf8');
  assert.doesNotMatch(html,/noindex|nofollow/i);
  assert.match(html,/<title>五条ハーレム.*五条律/);
  assert.match(html,/<meta name="description" content="五条ハーレム/);
  assert.ok(html.includes('<link rel="canonical" href="https://tellurium23.github.io/gojo-harem-entry/">'));
  for (const host of ['gojo-media-site.vercel.app', '168.110.42.16']) {
    assert.ok(html.includes('href="https://' + host + '/home"'));
  }
});

test('return check verifies real article content and rejects a suspended or stale primary', async t => {
  const {verifyReturn} = await import('./verify-return.mjs');
  const server = createServer((req,res) => {
    const [,mode,kind,type,id] = req.url.split('/');
    if (mode === 'suspended') return res.writeHead(402).end();
    if (kind === 'home') return res.end('<html><script src="/_next/test.js"></script></html>');
    if (kind === 'post') return res.end('<meta property="og:type" content="article">');
    if (kind === 'api' && type === 'posts') return res.end(JSON.stringify({post:{id,html:mode === 'stale' ? 'old' : 'current',attachments:[]}}));
    res.writeHead(404).end();
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{ server.closeAllConnections(); return new Promise(resolve=>server.close(resolve)); });
  const origin = 'http://127.0.0.1:' + server.address().port;
  await verifyReturn(origin+'/primary',origin+'/standby');
  await assert.rejects(verifyReturn(origin+'/suspended',origin+'/standby'),/HTTP 402/);
  await assert.rejects(verifyReturn(origin+'/stale',origin+'/standby'),/differs/);
});

test('the public entrance selects a working site on each visit', async t => {
  const server = createServer(async (req,res) => {
    const file = {'/':'index.html','/entry.js':'entry.js','/entry.css':'entry.css'}[req.url];
    if (!file) return res.writeHead(404).end();
    const type = {'index.html':'text/html','entry.js':'application/javascript','entry.css':'text/css'}[file];
    res.writeHead(200,{'Content-Type':type + '; charset=utf-8'}).end(await readFile(join(__dirname,'docs',file)));
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve=>server.close(resolve)); });
  const browser = await chromium.launch({executablePath:process.env.ENTRY_BROWSER_PATH || undefined});
  t.after(()=>browser.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const primary = 'https://gojo-media-site.vercel.app', standby = 'https://168.110.42.16';
  const logo = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="6"><rect width="32" height="6"/></svg>';

  const cases = [
    {name:'both healthy selects Vercel', db:[true,true], logo:[true,true], expect:primary},
    {name:'Vercel disabled selects Oracle',db:[false,true],logo:[false,true],expect:standby},
    {name:'sudden Vercel outage after the last check',db:[true,true],logo:[false,true],expect:standby},
    {name:'Vercel returns a readable public article again',db:[true,true],logo:[true,false],expect:primary},
    {name:'Vercel can serve images but cannot read articles',db:[false,true],logo:[true,true],expect:standby},
    {name:'both unavailable keeps the two manual links',db:[false,false],logo:[false,false],expect:null},
    {name:'report unavailable uses live probes',db:null,logo:[false,true],expect:standby},
    {name:'expired report cannot keep a healthy primary out',db:[false,true],old:true,logo:[true,true],expect:primary},
    {name:'an HTML error page cannot pass the logo check',db:[true,true],htmlError:true,logo:[true,true],expect:standby},
    {name:'two freshly unreachable hosts keep the entrance open',db:[true,true],logo:[false,false],expect:null},
  ];
  for (const c of cases) await t.test(c.name, async () => {
    const context = await browser.newContext();
    try {
      await context.route('https://raw.githubusercontent.com/**', route => route.fulfill({
        status:c.db ? 200 : 503, contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},
        body:JSON.stringify({checkedAt:new Date(Date.now()-(c.old?48:0)*3600000).toISOString(), primary:c.db?.[0], standby:c.db?.[1]}),
      }));
      for (const [i,host] of [primary,standby].entries()) {
        await context.route(host + '/**', route => {
          const u = new URL(route.request().url());
          if (u.pathname === '/home') return route.fulfill({contentType:'text/html',body:'<title>Home</title>'});
          assert.equal(u.pathname,'/_next/image');
          if (i === 0 && c.htmlError) return route.fulfill({contentType:'text/html',body:'maintenance'});
          return route.fulfill(c.logo[i] ? {contentType:'image/svg+xml',body:logo} : {status:402,body:'disabled'});
        });
      }
      const page = await context.newPage();
      await page.goto(origin);
      if (c.expect) {
        await page.waitForURL(c.expect + '/home',{timeout:14000});
      } else {
        await page.getByRole('status').filter({hasText:'両方のサイト'}).waitFor({timeout:14000});
        assert.equal(page.url(),origin + '/');
        assert.deepEqual(await page.getByRole('link').evaluateAll(links=>links.map(link=>link.href)),[primary+'/home',standby+'/home']);
      }
    } finally { await context.close(); }
  });
});
