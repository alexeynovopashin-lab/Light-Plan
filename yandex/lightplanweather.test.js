// node --test yandex/lightplanweather.test.js — no network or credentials needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { handler } = require('./lightplanweather/index.js');

test('a hit retains upstream age, including gzip; stale remains labelled', async t => {
  const previousKey = process.env.LP_KEY;
  process.env.LP_KEY = 'fixture';
  t.after(() => {
    if (previousKey == null) delete process.env.LP_KEY;
    else process.env.LP_KEY = previousKey;
  });
  let now = 1800000000000;
  let online = true;
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', async () => online
    ? new Response('{}', { headers: { Age: '10' } })
    : new Response('', { status: 503 }));

  for (const [kind, ttl] of [['forecast', 3000000], ['air', 10200000]]) {
    const at = now - 10000;
    const get = gzip => handler({
      headers: { 'X-LP-Key': 'fixture', 'Accept-Encoding': gzip ? 'gzip' : '' },
      queryStringParameters: { kind, lat: '56', lon: '85' },
    });
    async function check(state, gzip = false) {
      const r = await get(gzip);
      assert.equal(r.statusCode, 200);
      assert.equal(r.headers['X-LP-Cache'], state);
      assert.equal(r.headers['X-LP-Fetched-At'], String(at));
      assert.equal(r.headers['X-LP-Stale'], state === 'stale' ? '1' : undefined);
    }
    online = true;
    await check('miss');
    now = at + ttl - 1;
    await check('hit', true);
    online = false;
    now++;
    await check('stale');
    now = at + 86400000;
    assert.notEqual((await get(false)).statusCode, 200);
  }
});

test('horizon: six rounded points in one call, cached, bad input refused, never eats the forecast share', async t => {
  const previousKey = process.env.LP_KEY;
  process.env.LP_KEY = 'fixture';
  t.after(() => { if (previousKey == null) delete process.env.LP_KEY; else process.env.LP_KEY = previousKey; });
  let now = 1900000000000;
  t.mock.method(Date, 'now', () => now);
  const urls = [];
  t.mock.method(globalThis, 'fetch', async u => { urls.push(new URL(u)); return new Response('[]'); });
  const get = (kind, lat, lon) => handler({ headers: { 'X-LP-Key': 'fixture' }, queryStringParameters: { kind, lat, lon } });

  const six = n => Array(6).fill(n).join(',');
  let r = await get('horizon', '56.23,55.9,55.7,56.2,55.9,55.7', '84.3,83.6,83,85.6,86.3,-0.04');
  assert.equal(r.statusCode, 200);
  assert.equal(urls[0].searchParams.get('latitude'), '56.2,55.9,55.7,56.2,55.9,55.7');
  assert.equal(urls[0].searchParams.get('hourly'), 'cloud_cover_low');
  assert.equal(urls[0].searchParams.get('timezone'), 'GMT');
  r = await get('horizon', '56.21,55.9,55.7,56.2,55.9,55.7', '84.3,83.6,83,85.6,86.3,-0.04');
  assert.equal(r.headers['X-LP-Cache'], 'hit');
  assert.equal(urls.length, 1);

  for (const [la, lo] of [['', ''], ['1,2', '1'], [six(1) + ',1', six(1) + ',1'], ['91', '1'], ['1,x', '1,1'], [undefined, undefined]])
    assert.equal((await get('horizon', la, lo)).statusCode, 400);
  assert.equal((await get('forecast', '1,2', '1,2')).statusCode, 400);

  let refused = 0;
  for (let i = 0; i < 400; i++) {
    now += 2000; // stay under the per-IP brake
    if ((await get('horizon', six((i % 800) / 10), six(10))).statusCode === 429) refused++;
  }
  assert.ok(refused > 0, 'horizon stops at its share of the ceiling');
  now += 61000;
  assert.equal((await get('forecast', '10', '10')).statusCode, 200, 'the forecast still has room');
  assert.equal(urls.at(-1).searchParams.get('latitude'), '10.00');
});
