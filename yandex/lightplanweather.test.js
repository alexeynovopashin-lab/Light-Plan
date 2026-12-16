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

  for (const [kind, ttl] of [['forecast', 3600000], ['air', 10800000]]) {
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
