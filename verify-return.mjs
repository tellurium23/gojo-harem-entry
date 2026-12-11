import {isDeepStrictEqual} from 'node:util';

const primary = 'https://gojo-media-site.vercel.app';
const standby = 'https://168.110.42.16';
const articles = ['0cc4aae0-6901-4a34-bce6-a2f11e4f0730', 'quest-tdr22-shogi10-mtvo1jpftmnb'];

async function read(origin, path) {
  const response = await fetch(origin + path, {redirect:'error', signal:AbortSignal.timeout(15000)});
  if (response.status !== 200) {
    await response.body?.cancel();
    throw Error(origin + path + ' returned HTTP ' + response.status);
  }
  return response;
}

async function article(origin, id) {
  const payload = await (await read(origin, '/api/posts/' + id)).json();
  const post = payload.post;
  if (post?.id !== id || typeof post.html !== 'string' || !post.html.trim()) throw Error('Public article unavailable on ' + origin);
  return {id:post.id, html:post.html, attachments:post.attachments};
}

export async function verifyReturn(main = primary, backup = standby) {
  for (const origin of [main, backup]) {
    const html = await (await read(origin, '/home')).text();
    if (!html.includes('/_next/') || !html.includes('<html')) throw Error('Unexpected homepage on ' + origin);
  }
  for (const id of articles) {
    const [a,b] = await Promise.all([article(main,id), article(backup,id)]);
    if (!isDeepStrictEqual(a,b)) throw Error('Article content differs for ' + id);
    const html = await (await read(main,'/post/'+id)).text();
    if (!html.includes('property="og:type" content="article"')) throw Error('Unexpected article page for ' + id);
  }
}
if (import.meta.main) {
  try {
    await verifyReturn();
    console.log('Both homes are open. Two public articles, including the Oracle-period game, match and open on Vercel.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
