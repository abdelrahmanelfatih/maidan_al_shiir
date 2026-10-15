/**
 * Simple in-memory rate limiter with a 1-hour sliding window.
 */

function createLimiter(maxPerHour) {
  const requests = new Map();

  // Periodically cleanup IPs that haven't been active in over 1 hour
  const cleanupInterval = setInterval(() => {
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    for (const [ip, timestamps] of requests.entries()) {
      const active = timestamps.filter(ts => ts > oneHourAgo);
      if (active.length === 0) {
        requests.delete(ip);
      } else {
        requests.set(ip, active);
      }
    }
  }, 10 * 60 * 1000);

  if (cleanupInterval.unref) {
    cleanupInterval.unref();
  }

  return function rateLimiterMiddleware(req, res, next) {
    const ip = req.ip || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const oneHourAgo = now - 60 * 60 * 1000;

    const timestamps = requests.get(ip) || [];
    const validTimestamps = timestamps.filter(ts => ts > oneHourAgo);

    if (validTimestamps.length >= maxPerHour) {
      return res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'تجاوزت الحد المسموح. حاول مرة أخرى لاحقًا.',
          retryable: true
        }
      });
    }

    validTimestamps.push(now);
    requests.set(ip, validTimestamps);
    next();
  };
}

module.exports = {
  createLimiter
};
