const { isLoopbackAddress } = require('../db/config');

const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const poemPath = id => '/diwan/poems/' + encodeURIComponent(id);
const poetPath = (id, page = 1) => '/diwan/poets/' + encodeURIComponent(id) + (page > 1 ? '?page=' + page : '');
const libraryPath = (page = 1) => '/diwan' + (page > 1 ? '?page=' + page : '');
const periodsPath = '/diwan/periods';
const collectionsPath = '/diwan/collections';
const metersPath = '/diwan/meters';
const purposesPath = '/diwan/purposes';
const rhymesPath = '/diwan/rhymes';

function collectionPath(slug, { page = 1, q = '' } = {}) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (page > 1) params.set('page', page);
  return collectionsPath + (slug ? '/' + encodeURIComponent(slug) : '') + (params.size ? '?' + params : '');
}

function periodPath(slug, { view = 'poems', page = 1, q = '' } = {}) {
  const params = new URLSearchParams();
  if (view === 'poets') params.set('view', view);
  if (q) params.set('q', q);
  if (page > 1) params.set('page', page);
  return periodsPath + '/' + encodeURIComponent(slug) + (params.size ? '?' + params : '');
}

function meterPath(slug, { page = 1, q = '', poet = '', period = '' } = {}) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (poet) params.set('poet', poet);
  if (period) params.set('period', period);
  if (page > 1) params.set('page', page);
  return metersPath + (slug ? '/' + encodeURIComponent(slug) : '') + (params.size ? '?' + params : '');
}

function purposePath(slug, { page = 1, q = '', poet = '', period = '', meter = '' } = {}) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (poet) params.set('poet', poet);
  if (period) params.set('period', period);
  if (meter) params.set('meter', meter);
  if (page > 1) params.set('page', page);
  return purposesPath + (slug ? '/' + encodeURIComponent(slug) : '') + (params.size ? '?' + params : '');
}

function rhymePath(slug, { page = 1, q = '', poet = '', period = '', meter = '', purpose = '' } = {}) {
  const params = new URLSearchParams();
  if (q) params.set('q', q); if (poet) params.set('poet', poet); if (period) params.set('period', period);
  if (meter) params.set('meter', meter); if (purpose) params.set('purpose', purpose); if (page > 1) params.set('page', page);
  return rhymesPath + (slug ? '/' + encodeURIComponent(slug) : '') + (params.size ? '?' + params : '');
}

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

module.exports = { uuidPattern, poemPath, poetPath, libraryPath, periodsPath, periodPath,
  collectionsPath, collectionPath, metersPath, meterPath, purposesPath, purposePath, rhymesPath, rhymePath, publicSite };
