process.env.DATA_BACKEND = 'postgres';
process.env.DIWAN_LOCAL_PREVIEW = 'false';
require('dotenv').config();
const { performance } = require('node:perf_hooks');
const app = require('../index');
const { closePool } = require('./pool');

const routes = ['/diwan/meters', '/diwan/meters/tawil', '/diwan/meters/tawil?q=%D9%8A%D8%A7%20%D9%84%D9%8A%D9%84&period=abbasid',
  '/diwan/purposes', '/diwan/purposes/hamasa', '/diwan/purposes/hamasa?q=%D9%8A%D8%A7%20%D9%84%D9%8A%D9%84&period=abbasid&meter=tawil',
  '/diwan/rhymes', '/diwan/rhymes/alif', '/diwan/rhymes/alif?period=abbasid&meter=tawil&purpose=hamasa'];
const percentile = values => values.sort((a, b) => a - b)[Math.ceil(values.length * .95) - 1];
async function hit(origin, route) {
  const started = performance.now();
  const response = await fetch(origin + route);
  await response.arrayBuffer();
  return { status: response.status, ms: performance.now() - started };
}
async function run() {
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  for (let i = 0; i < 2; i++) for (const route of routes) await hit(origin, route);
  const serial = Object.fromEntries(routes.map(route => [route, []]));
  for (let i = 0; i < 6; i++) for (const route of routes) serial[route].push((await hit(origin, route)).ms);
  const mixed = Object.fromEntries(routes.map(route => [route, []]));
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let i = 0; i < routes.length * 2; i++) mixed[routes[i % routes.length]].push((await hit(origin, routes[i % routes.length])).ms);
  }));
  const summarize = set => Object.fromEntries(Object.entries(set).map(([route, values]) => [route, {
    requests: values.length, p95Ms: Number(percentile(values).toFixed(2)), medianMs: Number(values.sort((a,b)=>a-b)[Math.ceil(values.length*.5)-1].toFixed(2))
  }]));
  console.log(JSON.stringify({ serial: summarize(serial), mixed: summarize(mixed) }, null, 2));
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await closePool();
}
run().catch(error => { console.error(error.stack || error.message); process.exitCode = 1; }).finally(() => {});
