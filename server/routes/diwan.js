const express = require('express');
const router = express.Router();
const { usePostgres } = require('../db/config');
const diwanRepo = require('../repositories/diwanRepository');
const preview = require('../lib/diwanPreview');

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

// GET /api/diwan/poems?q=&period=all&page=1&limit=25
router.get('/poems', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const period = typeof req.query.period === 'string' ? req.query.period : 'all';
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 25;
    const result = await diwanRepo.searchDiwanPoems({ q, period, page, limit }, res.locals.preview);
    res.json(result);
  } catch (err) {
    next(err);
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
