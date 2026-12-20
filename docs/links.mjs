const sharedBase = 'https://tellurium23.github.io/gojo-harem-entry/?post=';
const validId = id => /^[A-Za-z0-9_-]{1,180}$/.test(id);

// Only the hosts already in the two navigation links can be destinations.
export function articlePath(search, hash) {
  const ids = new URLSearchParams(search).getAll('post');
  if (!ids.length) return '/home';
  if (ids.length !== 1 || !validId(ids[0])) return null;
  return '/post/' + ids[0] + hash;
}

// Replace whole direct post links, including links in Markdown and quoted HTML.
// Keep punctuation and anchors. Never forward signed queries to the shared host.
const direct = /https?:\/\/(?:gojo-media-site\.vercel\.app|168\.110\.42\.16)\/post\/([A-Za-z0-9_-]+)\/?/gi;
export function convertLinks(text) {
  let count = 0, skipped = 0;
  const output = text.replace(direct, (match, id, start) => {
    const end = start + match.length;
    const before = text[start - 1] || '';
    const after = text[end] || '';
    if (/[A-Za-z0-9_/@%?&]/.test(before) || (before === '=' && start > 1 && /[?&][^&\s]*=$/.test(text.slice(Math.max(0, start - 256), start)))) return match;
    if (!validId(id) || /[A-Za-z0-9_/?%&=+@\\-]/.test(after) || (after === '.' && /[A-Za-z0-9]/.test(text[end + 1] || ''))) {
      skipped++;
      return match;
    }
    count++;
    return sharedBase + id;
  });
  return {output, count, skipped};
}
