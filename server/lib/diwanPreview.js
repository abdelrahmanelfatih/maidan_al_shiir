const host = '127.0.0.1';

function enabled(env = process.env) {
  return env.NODE_ENV === 'development' && env.DIWAN_LOCAL_PREVIEW === 'true';
}

function allowsRequest(req) {
  if (!enabled()) return false;
  // Check the listener itself. A wildcard listener can also receive local requests.
  const listener = req.socket.server?.address();
  if (listener?.address !== host || req.socket.remoteAddress !== host) return false;
  const authority = req.headers.host;
  if (![host, 'localhost'].some(name => authority === name + ':' + listener.port)) return false;
  if (Object.keys(req.headers).some(key => key === 'forwarded' || key.startsWith('x-forwarded-'))) return false;
  const origin = req.headers.origin;
  return (!origin || origin === 'http://' + authority) &&
    (!req.headers['sec-fetch-site'] || ['same-origin', 'none'].includes(req.headers['sec-fetch-site']));
}

module.exports = { host, enabled, allowsRequest };
