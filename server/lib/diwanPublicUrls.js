const { isLoopbackAddress } = require('../db/config');

const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const poemPath = id => '/diwan/poems/' + encodeURIComponent(id);
const poetPath = (id, page = 1) => '/diwan/poets/' + encodeURIComponent(id) + (page > 1 ? '?page=' + page : '');
const libraryPath = (page = 1) => '/diwan' + (page > 1 ? '?page=' + page : '');

function publicSite(env = process.env) {
  let origin = '';
  if (!env.PUBLIC_BASE_URL) return { origin, indexable: false };
  try {
    const url = new URL(env.PUBLIC_BASE_URL);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password &&
        url.pathname === '/' && !url.search && !url.hash) origin = url.origin;
  } catch { /* no absolute URLs until deployment config supplies an origin */ }
  const host = origin ? new URL(origin).hostname.replace(/\.$/, '') : '';
  const indexable = env.NODE_ENV === 'production' && env.PUBLIC_INDEXING === 'true' &&
    origin.startsWith('https://') && !isLoopbackAddress(host) && !host.endsWith('.localhost');
  return { origin, indexable };
}

module.exports = { uuidPattern, poemPath, poetPath, libraryPath, publicSite };
