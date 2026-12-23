const test = require('node:test');
const assert = require('node:assert/strict');

const cache = require('./cache');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('returns stored values and undefined for missing keys', () => {
  cache.set('cache-test:present', { ok: true }, 5_000);
  assert.deepEqual(cache.get('cache-test:present'), { ok: true });
  assert.equal(cache.get('cache-test:absent'), undefined);
});

test('expires entries once their TTL has passed', async () => {
  cache.set('cache-test:short', 'value', 5);
  assert.equal(cache.get('cache-test:short'), 'value');

  await wait(15);
  assert.equal(cache.get('cache-test:short'), undefined, 'entry is evicted after its TTL');
  assert.equal(cache.get('cache-test:short'), undefined, 'a second read stays empty');
});

test('invalidate removes a single key', () => {
  cache.set('cache-test:single', 1, 5_000);
  cache.invalidate('cache-test:single');
  assert.equal(cache.get('cache-test:single'), undefined);
});

test('invalidatePrefix removes only matching keys', () => {
  cache.set('cache-test:prefix:a', 1, 5_000);
  cache.set('cache-test:prefix:b', 2, 5_000);
  cache.set('cache-test:other', 3, 5_000);

  cache.invalidatePrefix('cache-test:prefix:');

  assert.equal(cache.get('cache-test:prefix:a'), undefined);
  assert.equal(cache.get('cache-test:prefix:b'), undefined);
  assert.equal(cache.get('cache-test:other'), 3);

  cache.invalidate('cache-test:other');
});

test('storing a key again replaces its value and TTL', async () => {
  cache.set('cache-test:replace', 'first', 5);
  cache.set('cache-test:replace', 'second', 5_000);

  await wait(15);
  assert.equal(cache.get('cache-test:replace'), 'second');

  cache.invalidate('cache-test:replace');
});

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

for (const [label, drop] of [
  ['exact', (key) => cache.invalidate(key)],
  ['prefix', () => cache.invalidatePrefix('cache-test:gen:')],
]) {
  test(`${label} invalidation: stale factory settling before its replacement writes nothing`, async () => {
    const key = `cache-test:gen:before-${label}`;
    const oldRun = deferred();
    const newRun = deferred();

    const oldCall = cache.wrap(key, () => oldRun.promise, 5_000);
    await flush();
    drop(key);
    const newCall = cache.wrap(key, () => newRun.promise, 5_000);
    await flush();

    oldRun.resolve('stale');
    assert.equal(await oldCall, 'stale');
    assert.equal(cache.get(key), undefined, 'stale value is not stored');
    let thirdCalls = 0;
    const thirdCall = cache.wrap(key, () => ++thirdCalls, 5_000);

    newRun.resolve('fresh');
    assert.equal(await newCall, 'fresh');
    assert.equal(await thirdCall, 'fresh', 'replacement stays in flight');
    assert.equal(thirdCalls, 0);
    assert.equal(cache.get(key), 'fresh');
    cache.invalidate(key);
  });

  test(`${label} invalidation: stale factory settling after its replacement does not overwrite it`, async () => {
    const key = `cache-test:gen:after-${label}`;
    const oldRun = deferred();
    const newRun = deferred();

    const oldCall = cache.wrap(key, () => oldRun.promise, 5_000);
    await flush();
    drop(key);
    const newCall = cache.wrap(key, () => newRun.promise, 5_000);
    await flush();

    newRun.resolve('fresh');
    assert.equal(await newCall, 'fresh');
    oldRun.resolve('stale');
    assert.equal(await oldCall, 'stale');
    assert.equal(cache.get(key), 'fresh');
    cache.invalidate(key);
  });
}

test('stale factory rejection does not clear the replacement in-flight entry', async () => {
  const key = 'cache-test:gen:reject';
  const oldRun = deferred();
  const newRun = deferred();

  const oldCall = cache.wrap(key, () => oldRun.promise, 5_000);
  await flush();
  cache.invalidate(key);
  const newCall = cache.wrap(key, () => newRun.promise, 5_000);
  await flush();

  oldRun.reject(new Error('boom'));
  await assert.rejects(oldCall, /boom/);
  let thirdCalls = 0;
  const thirdCall = cache.wrap(key, () => ++thirdCalls, 5_000);

  newRun.resolve('fresh');
  assert.equal(await newCall, 'fresh');
  assert.equal(await thirdCall, 'fresh');
  assert.equal(thirdCalls, 0);
  cache.invalidate(key);
});

test('factory isCurrent reflects invalidation', async () => {
  const key = 'cache-test:gen:is-current';
  const run = deferred();
  let check;
  const call = cache.wrap(key, ({ isCurrent }) => {
    check = isCurrent;
    return run.promise;
  }, 5_000);
  await flush();
  assert.equal(check(), true);
  cache.invalidate(key);
  assert.equal(check(), false);
  run.resolve('x');
  await call;
  assert.equal(cache.get(key), undefined);
});

test('ordinary hits and in-flight sharing are unchanged', async () => {
  const key = 'cache-test:gen:ordinary';
  let calls = 0;
  const factory = async () => {
    calls += 1;
    return 'v';
  };
  const [a, b] = await Promise.all([cache.wrap(key, factory, 5_000), cache.wrap(key, factory, 5_000)]);
  assert.equal(a, 'v');
  assert.equal(b, 'v');
  assert.equal(await cache.wrap(key, factory, 5_000), 'v');
  assert.equal(calls, 1);
  cache.invalidate(key);
});
