const express = require('express');
const { usePostgres } = require('../db/config');
const preview = require('../lib/diwanPreview');
const repo = require('../repositories/diwanRepository');
const collections = require('../repositories/diwanCollectionRepository');
const urls = require('../lib/diwanPublicUrls');
const view = require('../views/diwanPublic');
const { periodNote } = require('../lib/diwanPeriods');
const { normalizeText } = require('../lib/textSearch');

const router = express.Router();
const sitemapNamespace = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const sitemapEntryLimit = 50_000;
const hexDigits = '0123456789abcdef';

function notFound(res, site) {
  return res.set('X-Robots-Tag', 'noindex, nofollow').status(404)
    .send(view.unavailablePage(site, 'الصفحة غير متاحة'));
}

function dbUnavailable(res, site) {
  return res.set('X-Robots-Tag', 'noindex, nofollow').status(503)
    .send(view.unavailablePage(site, 'الديوان غير متاح مؤقتًا'));
}

function publicRequest(handler) {
  return async (req, res, next) => {
    const site = urls.publicSite();
    res.set('Cache-Control', 'no-store');
    if (!site.indexable) res.set('X-Robots-Tag', 'noindex, nofollow');
    try {
      await handler(req, res, site, next);
    } catch (error) {
      if (error instanceof URIError) return res.sendStatus(400);
      next(error);
    }
  };
}

function pageNumber(req) {
  const raw = req.query.page;
  if (raw === undefined) return 1;
  if (typeof raw !== 'string' || !/^[1-9][0-9]{0,5}$/.test(raw)) return null;
  return Number(raw);
}

function canonicalRedirect(req, res, canonical) {
  if (req.path === canonical.split('?')[0] && req.query.page !== '1') return false;
  res.redirect(301, canonical);
  return true;
}

router.get('/diwan', publicRequest(async (req, res, site) => {
  const page = pageNumber(req);
  if (!page) return notFound(res, site);
  if (!usePostgres()) return dbUnavailable(res, site);
  const data = await repo.listDiwanPoets({ page, limit: 36, sort: 'alpha' }, false);
  if (page > data.totalPages) return notFound(res, site);
  if (!canonicalRedirect(req, res, urls.libraryPath(page))) res.send(view.libraryPage(site, data));
}));

async function publicPeriods() {
  const periods = await repo.listDiwanPeriods(false, { publicDiscovery: true });
  return periods.filter(period => period.poetCount > 0 && periodNote(period.slug));
}

router.get('/diwan/periods', publicRequest(async (req, res, site) => {
  if (!usePostgres()) return dbUnavailable(res, site);
  if (req.path !== urls.periodsPath) return res.redirect(301, urls.periodsPath);
  const periods = await publicPeriods();
  if (!periods.length) return notFound(res, site);
  res.send(view.periodDirectory(site, periods));
}));

router.get(urls.metersPath, publicRequest(async (req, res, site) => {
  if (!usePostgres()) return dbUnavailable(res, site);
  if (req.path !== urls.metersPath) return res.redirect(301, urls.metersPath);
  const meters = await repo.listDiwanMeters(false);
  res.send(view.meterDirectory(site, meters));
}));

router.get(urls.metersPath + '/:slug', publicRequest(async (req, res, site) => {
  const slug = req.params.slug.toLowerCase();
  const page = pageNumber(req);
  const string = key => req.query[key] === undefined ? '' : req.query[key];
  const q = string('q'), poet = string('poet'), period = string('period');
  if (!/^[a-z0-9-]+$/.test(slug) || !page || [q, poet, period].some(value => typeof value !== 'string' || [...value].length > 160)) {
    return notFound(res, site);
  }
  if (!usePostgres()) return dbUnavailable(res, site);
  if ((q || poet) && (!normalizeText(q || poet))) {
    return res.set('X-Robots-Tag', 'noindex, nofollow').status(400)
      .send(view.unavailablePage(site, 'Ø¹Ø¨Ø§Ø±Ø© Ø¨Ø­Ø« ØºÙŠØ± ØµØ§Ù„Ø­Ø©'));
  }
  const data = await repo.getDiwanMeter(slug, { q: q.trim(), poet: poet.trim(), period: period.trim() || 'all', page }, false);
  if (!data || page > data.poems.totalPages) return notFound(res, site);
  const canonical = urls.meterPath(slug, { page, q: q.trim(), poet: poet.trim(), period: period.trim() });
  if (canonicalRedirect(req, res, canonical)) return;
  if ((q || poet || period) && site.indexable) res.set('X-Robots-Tag', 'noindex, follow');
  res.send(view.meterPage(site, data, { q: q.trim(), poet: poet.trim(), period: period.trim() }));
}));

router.get(urls.purposesPath, publicRequest(async (req, res, site) => {
  if (!usePostgres()) return dbUnavailable(res, site);
  if (req.path !== urls.purposesPath) return res.redirect(301, urls.purposesPath);
  const purposes = await repo.listDiwanPurposes(false);
  res.send(view.purposeDirectory(site, purposes));
}));

router.get(urls.purposesPath + '/:slug', publicRequest(async (req, res, site) => {
  const slug = req.params.slug.toLowerCase();
  const page = pageNumber(req);
  const string = key => req.query[key] === undefined ? '' : req.query[key];
  const q = string('q'), poet = string('poet'), period = string('period'), meter = string('meter');
  if (!/^[a-z0-9-]+$/.test(slug) || !page || [q, poet, period, meter].some(value => typeof value !== 'string' || [...value].length > 160)) {
    return notFound(res, site);
  }
  if (!usePostgres()) return dbUnavailable(res, site);
  if ([q, poet].some(value => value.trim() && !normalizeText(value))) {
    return res.set('X-Robots-Tag', 'noindex, nofollow').status(400).send(view.unavailablePage(site, 'عبارة بحث غير صالحة'));
  }
  const data = await repo.getDiwanPurpose(slug, { q: q.trim(), poet: poet.trim(), period: period.trim() || 'all', meter: meter.trim() || 'all', page }, false);
  if (!data || page > data.poems.totalPages) return notFound(res, site);
  const canonical = urls.purposePath(slug, { page, q: q.trim(), poet: poet.trim(), period: period.trim(), meter: meter.trim() });
  if (canonicalRedirect(req, res, canonical)) return;
  if ((q || poet || period || meter) && site.indexable) res.set('X-Robots-Tag', 'noindex, follow');
  res.send(view.purposePage(site, data, { q: q.trim(), poet: poet.trim(), period: period.trim(), meter: meter.trim() }));
}));

router.get(urls.rhymesPath, publicRequest(async (req, res, site) => {
  if (!usePostgres()) return dbUnavailable(res, site);
  if (req.path !== urls.rhymesPath) return res.redirect(301, urls.rhymesPath);
  res.send(view.rhymeDirectory(site, await repo.listDiwanRhymes(false)));
}));

router.get(urls.rhymesPath + '/:slug', publicRequest(async (req, res, site) => {
  const slug = req.params.slug.toLowerCase(), page = pageNumber(req);
  const string = key => req.query[key] === undefined ? '' : req.query[key];
  const q = string('q'), poet = string('poet'), period = string('period'), meter = string('meter'), purpose = string('purpose');
  if (!/^[a-z0-9-]+$/.test(slug) || !page || [q,poet,period,meter,purpose].some(v => typeof v !== 'string' || [...v].length > 160)) return notFound(res, site);
  if (!usePostgres()) return dbUnavailable(res, site);
  if ([q,poet].some(v => v.trim() && !normalizeText(v))) return res.status(400).send(view.unavailablePage(site, 'عبارة بحث غير صالحة'));
  const data = await repo.getDiwanRhyme(slug, { q:q.trim(), poet:poet.trim(), period:period.trim() || 'all', meter:meter.trim() || 'all', purpose:purpose.trim() || 'all', page }, false);
  if (!data || page > data.poems.totalPages) return notFound(res, site);
  const filters = { q:q.trim(), poet:poet.trim(), period:period.trim(), meter:meter.trim(), purpose:purpose.trim() };
  if (canonicalRedirect(req, res, urls.rhymePath(slug, { page, ...filters }))) return;
  if (Object.values(filters).some(Boolean) && site.indexable) res.set('X-Robots-Tag', 'noindex, follow');
  res.send(view.rhymePage(site, data, filters));
}));

router.get('/diwan/periods/:slug', publicRequest(async (req, res, site) => {
  const slug = req.params.slug.toLowerCase();
  const note = periodNote(slug);
  const page = pageNumber(req);
  const mode = req.query.view ?? 'poems';
  if (!note || !page || !['poems', 'poets'].includes(mode)) return notFound(res, site);
  if (!usePostgres()) return dbUnavailable(res, site);
  const raw = req.query.q ?? '';
  if (typeof raw !== 'string' || [...raw].length > 160 || (raw.trim() && !normalizeText(raw))) {
    return res.set('X-Robots-Tag', 'noindex, nofollow').status(400)
      .send(view.unavailablePage(site, 'عبارة بحث غير صالحة'));
  }
  const q = raw.trim();
  const options = { period: slug, exactPeriod: true, q, page };
  const listing = mode === 'poets' ? repo.listDiwanPoets : repo.searchDiwanPoems;
  const [[period], results] = await Promise.all([
    repo.listDiwanPeriods(false, { slug, related: note.related }),
    listing(options, false)
  ]);
  if (!period || page > results.totalPages) return notFound(res, site);
  const canonical = urls.periodPath(slug, { view: mode, page, q });
  if (req.path !== canonical.split('?')[0] || req.query.page === '1' || req.query.view === 'poems') {
    return res.redirect(301, canonical);
  }
  if (q && site.indexable) res.set('X-Robots-Tag', 'noindex, follow');
  res.send(view.periodPage(site, { period, note, mode, results, q }));
}));

router.get('/diwan/poems/:identifier', publicRequest(async (req, res, site) => {
  const identifier = req.params.identifier;
  if (!/^[a-z0-9][a-z0-9._~-]{0,254}$/i.test(identifier)) return notFound(res, site);
  if (!usePostgres()) return dbUnavailable(res, site);
  const data = await repo.getDiwanPoemById(urls.uuidPattern.test(identifier) ? identifier.toLowerCase() : identifier,
    false, { publicPage: true });
  if (!data) return notFound(res, site);
  if (req.path !== urls.poemPath(data.poem.id)) return res.redirect(301, urls.poemPath(data.poem.id));
  res.send(view.poemPage(site, data));
}));

router.get(urls.collectionsPath, publicRequest(async (req, res, site) => {
  const page = pageNumber(req);
  if (!page) return notFound(res, site);
  if (!usePostgres()) return dbUnavailable(res, site);
  const data = await collections.listPublicCollections(page);
  if (!data.total || page > data.totalPages) return notFound(res, site);
  if (!canonicalRedirect(req, res, urls.collectionPath(null, { page }))) {
    res.send(view.collectionDirectory(site, data));
  }
}));

router.get(urls.collectionsPath + '/:slug', publicRequest(async (req, res, site) => {
  const slug = req.params.slug.toLowerCase();
  const page = pageNumber(req);
  const raw = req.query.q ?? '';
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || !page) return notFound(res, site);
  if (!usePostgres()) return dbUnavailable(res, site);
  if (typeof raw !== 'string' || [...raw].length > 160 || (raw.trim() && !normalizeText(raw))) {
    return res.set('X-Robots-Tag', 'noindex, nofollow').status(400)
      .send(view.unavailablePage(site, 'عبارة بحث غير صالحة'));
  }
  const q = raw.trim();
  const data = await collections.readPublicCollection(slug, { page, q });
  if (!data || page > data.totalPages) return notFound(res, site);
  if (canonicalRedirect(req, res, urls.collectionPath(slug, { page, q }))) return;
  if (q && site.indexable) res.set('X-Robots-Tag', 'noindex, follow');
  res.send(view.collectionPage(site, data, q));
}));

router.get('/diwan/poets/:id', publicRequest(async (req, res, site) => {
  const id = req.params.id;
  const page = pageNumber(req);
  if (!urls.uuidPattern.test(id) || !page) return notFound(res, site);
  if (!usePostgres()) return dbUnavailable(res, site);
  const data = await repo.getDiwanPoetWithPoems(id.toLowerCase(), { page, publicPage: true }, false);
  if (!data || page > data.totalPages) return notFound(res, site);
  if (!canonicalRedirect(req, res, urls.poetPath(data.poet.id, page))) res.send(view.poetPage(site, data));
}));

// Old query-string URLs remain usable. Preview stays on its existing local
// UI and never reaches any canonical page or sitemap route.
router.get('/collection.html', publicRequest(async (req, res, site, next) => {
  res.set('X-Robots-Tag', 'noindex, nofollow');
  const { poemId, poetId } = req.query;
  if ((!poemId && !poetId) || preview.allowsRequest(req) || !usePostgres()) return next();
  if (poemId) {
    if (typeof poemId !== 'string' || poemId.length > 255) return notFound(res, site);
    const poem = await repo.getDiwanPoemById(urls.uuidPattern.test(poemId) ? poemId.toLowerCase() : poemId, false);
    return poem ? res.redirect(301, urls.poemPath(poem.poem.id)) : notFound(res, site);
  }
  const page = pageNumber(req);
  if (typeof poetId !== 'string' || poetId.length > 255 || !page) return notFound(res, site);
  const poet = await repo.getDiwanPoetWithPoems(urls.uuidPattern.test(poetId) ? poetId.toLowerCase() : poetId,
    { page, limit: 30 }, false);
  return poet && page <= poet.totalPages
    ? res.redirect(301, urls.poetPath(poet.poet.id, page)) : notFound(res, site);
}));

router.get('/robots.txt', publicRequest((req, res, site) => {
  res.type('text/plain').send(site.indexable && usePostgres()
    ? `User-agent: *\nDisallow: /api/\nSitemap: ${site.origin}/sitemap.xml\n`
    : 'User-agent: *\nDisallow: /\n');
}));

function sitemap(res, site, paths, index = false) {
  const tag = index ? 'sitemap' : 'url';
  const root = index ? 'sitemapindex' : 'urlset';
  if (paths.length > sitemapEntryLimit) return res.sendStatus(503);
  return res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<${root} xmlns="${sitemapNamespace}">
${paths.map(path => `<${tag}><loc>${view.escape(site.origin + path)}</loc></${tag}>`).join('\n')}
</${root}>`);
}

function sitemapRequest(handler) {
  return publicRequest((req, res, site) => {
    if (!site.indexable || !usePostgres()) return res.sendStatus(404);
    return handler(req, res, site);
  });
}

router.get('/sitemap.xml', sitemapRequest((req, res, site) => {
  const depth = process.env.PUBLIC_SITEMAP_PREFIX_LENGTH === '2' ? 2 : 1;
  const digits = [...hexDigits];
  const prefixes = depth === 1 ? digits : digits.flatMap(a => digits.map(b => a + b));
  return sitemap(res, site, ['/sitemap-poets.xml', '/sitemap-periods.xml', '/sitemap-collections.xml', '/sitemap-meters.xml', '/sitemap-purposes.xml', '/sitemap-rhymes.xml',
    ...prefixes.map(prefix => '/sitemap-poems-' + prefix + '.xml')], true);
}));

router.get('/sitemap-meters.xml', sitemapRequest(async (req, res, site) => {
  const meters = await repo.listDiwanMeters(false);
  return sitemap(res, site, meters.length ? [urls.metersPath, ...meters.map(meter => urls.meterPath(meter.slug))] : []);
}));

router.get('/sitemap-purposes.xml', sitemapRequest(async (req, res, site) => {
  const purposes = await repo.listDiwanPurposes(false);
  return sitemap(res, site, purposes.length ? [urls.purposesPath, ...purposes.map(purpose => urls.purposePath(purpose.slug))] : []);
}));

router.get('/sitemap-rhymes.xml', sitemapRequest(async (req, res, site) => {
  const rhymes = await repo.listDiwanRhymes(false);
  return sitemap(res, site, rhymes.length ? [urls.rhymesPath, ...rhymes.map(rhyme => urls.rhymePath(rhyme.slug))] : []);
}));

router.get('/sitemap-collections.xml', sitemapRequest(async (req, res, site) => {
  const slugs = await collections.listPublicCollectionSlugs();
  return sitemap(res, site, slugs.length ? [urls.collectionsPath, ...slugs.map(slug => urls.collectionPath(slug))] : []);
}));

router.get('/sitemap-periods.xml', sitemapRequest(async (req, res, site) => {
  const periods = await publicPeriods();
  return sitemap(res, site, periods.length ? [urls.periodsPath, ...periods.map(period => urls.periodPath(period.slug))] : []);
}));

router.get('/sitemap-poets.xml', sitemapRequest(async (req, res, site) => {
  const ids = await repo.listPublicSitemapPoets();
  return sitemap(res, site, ['/diwan', ...ids.map(id => urls.poetPath(id))]);
}));

router.get('/sitemap-poems-:prefix.xml', sitemapRequest(async (req, res, site) => {
  const prefix = req.params.prefix;
  if (!/^[0-9a-f]{1,2}$/.test(prefix)) return res.sendStatus(404);
  const ids = await repo.listPublicSitemapPoems(prefix);
  return sitemap(res, site, ids.map(urls.poemPath));
}));

router.use('/diwan', publicRequest((req, res, site) => notFound(res, site)));

module.exports = router;
