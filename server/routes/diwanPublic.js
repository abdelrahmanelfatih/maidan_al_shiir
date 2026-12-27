const express = require('express');
const { usePostgres } = require('../db/config');
const preview = require('../lib/diwanPreview');
const repo = require('../repositories/diwanRepository');
const urls = require('../lib/diwanPublicUrls');
const view = require('../views/diwanPublic');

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
  return sitemap(res, site, ['/sitemap-poets.xml', ...prefixes.map(prefix => '/sitemap-poems-' + prefix + '.xml')], true);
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
