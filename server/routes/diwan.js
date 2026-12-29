const express = require('express');
const router = express.Router();
const { usePostgres } = require('../db/config');
const diwanRepo = require('../repositories/diwanRepository');
const preview = require('../lib/diwanPreview');
const { normalizeText } = require('../lib/textSearch');
const { acquireVerseSearch } = require('../lib/diwanSearchAdmission');

router.use((req, res, next) => {
  if (!usePostgres()) {
    return res.status(503).json({
      error: {
        code: 'DATABASE_REQUIRED',
        message: 'يتطلب الديوان الاتصال بقاعدة بيانات PostgreSQL.',
        retryable: false
      }
    });
  }
  res.locals.preview = preview.allowsRequest(req);
  if (res.locals.preview) res.set('Cache-Control', 'private, no-store');
  next();
});

// GET /api/diwan/periods
router.get('/periods', async (req, res, next) => {
  try {
    const periods = await diwanRepo.listDiwanPeriods(res.locals.preview);
    res.json({ periods });
  } catch (err) {
    next(err);
  }
});

// GET /api/diwan/poets?q=&period=all&sort=poems|alpha&page=1&limit=36
router.get('/poets', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const period = typeof req.query.period === 'string' ? req.query.period : 'all';
    const sort = req.query.sort === 'alpha' ? 'alpha' : 'poems';
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 36;
    const result = await diwanRepo.listDiwanPoets({ q, period, sort, page, limit }, res.locals.preview);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// GET /api/diwan/poets/:poetId?page=1&limit=30
router.get('/poets/:poetId', async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 30;
    const data = await diwanRepo.getDiwanPoetWithPoems(req.params.poetId, { page, limit }, res.locals.preview);
    if (!data) {
      return res.status(404).json({
        error: {
          code: 'POET_NOT_FOUND',
          message: 'لم يتم العثور على الشاعر المطلوب في الديوان.',
          retryable: false
        }
      });
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// GET /api/diwan/poems?q=&period=all&poet=&meter=all&page=1&limit=25
router.get('/poems', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const period = typeof req.query.period === 'string' ? req.query.period : 'all';
    const poet = typeof req.query.poet === 'string' ? req.query.poet : '';
    const meter = typeof req.query.meter === 'string' ? req.query.meter : 'all';
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 25;
    const result = await diwanRepo.searchDiwanPoems({ q, period, poet, meter, page, limit }, res.locals.preview);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Full text search is public only, even when a local preview is enabled.
router.get('/verse-search', async (req, res, next) => {
  const string = (key, fallback = '') => typeof req.query[key] === 'string' ? req.query[key] : fallback;
  const q = string('q');
  const term = normalizeText(q);
  if (!term || [...q].length > 256) {
    return res.status(400).json({ error: { code: 'INVALID_VERSE_QUERY',
      message: 'أدخل عبارة بحث لا تتجاوز ٢٥٦ حرفًا.', retryable: false } });
  }
  const controller = new AbortController();
  const abort = () => controller.abort();
  res.once('close', abort);
  let release;
  try {
    release = await acquireVerseSearch(term, controller.signal);
    if (controller.signal.aborted || res.destroyed) return;
    if (!release) {
      return res.set('Retry-After', '2').status(503).json({ error: {
        code: 'VERSE_SEARCH_BUSY', message: 'البحث مشغول الآن. حاول مرة أخرى بعد قليل.', retryable: true
      } });
    }
    const results = await diwanRepo.searchDiwanVerses({
      q, period: string('period', 'all'), poet: string('poet'), meter: string('meter', 'all'),
      page: req.query.page, limit: req.query.limit, matchLimit: req.query.matchLimit
    });
    if (!res.destroyed) res.json(results);
  } catch (err) {
    if (!res.destroyed) next(err);
  } finally {
    res.off('close', abort);
    // Keep the slot occupied until an already-running PostgreSQL query settles.
    release?.();
  }
});

// GET /api/diwan/poems/:poemId
router.get('/poems/:poemId', async (req, res, next) => {
  try {
    const data = await diwanRepo.getDiwanPoemById(req.params.poemId, res.locals.preview);
    if (!data) {
      return res.status(404).json({
        error: {
          code: 'POEM_NOT_FOUND',
          message: 'لم يتم العثور على القصيدة المطلوبة في الديوان.',
          retryable: false
        }
      });
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
