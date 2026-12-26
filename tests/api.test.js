import { afterEach, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { fetchClosestPmrSpot, fetchNearbyPmrSpots, searchParisPlaces } from '../js/api.js';

const PARIS_RECORDS_URL =
  'https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/stationnement-sur-voie-publique-emprises/records';
const IGN_COMPLETION_URL = 'https://data.geopf.fr/geocodage/completion/';
const POINT = "geom'POINT(2.352200 48.856600)'";

// Every test answers with a simulated response: no request reaches the network.
let originalFetch;
let calls;
let respond;

beforeEach(() => {
  originalFetch = globalThis.fetch;
  calls = [];
  respond = () => ({ ok: true, status: 200, body: { results: [] } });
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(url), init });
    const { ok, status, body } = await respond(url, init);
    return { ok, status, json: async () => body };
  };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const record = (lat, lon, extra = {}) => ({ geo_point_2d: { lat, lon }, ...extra });

describe('fetchNearbyPmrSpots', () => {
  test('queries Open Data Paris for GIG/GIC spots within the radius, nearest first', async () => {
    await fetchNearbyPmrSpots({ lat: 48.8566, lon: 2.3522, radiusMeters: 500, limit: 100, offset: 200 });

    assert.equal(calls.length, 1);
    const { url, init } = calls[0];
    assert.equal(`${url.origin}${url.pathname}`, PARIS_RECORDS_URL);
    assert.equal(
      url.searchParams.get('where'),
      `regpri="GIG/GIC" AND within_distance(geo_point_2d, ${POINT}, 500m)`,
    );
    assert.equal(url.searchParams.get('order_by'), `distance(geo_point_2d, ${POINT})`);
    assert.equal(url.searchParams.get('limit'), '100');
    assert.equal(url.searchParams.get('offset'), '200');
    assert.ok(url.searchParams.get('select').split(',').includes('geo_point_2d'));
    assert.equal(init.headers.Accept, 'application/json');
  });

  test('clamps the radius between 100 m and 5000 m and rounds it', async () => {
    const radiusOf = async (radiusMeters) => {
      await fetchNearbyPmrSpots({ lat: 48.8566, lon: 2.3522, radiusMeters });
      return calls.at(-1).url.searchParams.get('where').match(/, (\d+m)\)$/)[1];
    };
    assert.equal(await radiusOf(50), '100m');
    assert.equal(await radiusOf(9000), '5000m');
    assert.equal(await radiusOf(249.6), '250m');
  });

  test('uses default radius, limit and offset', async () => {
    await fetchNearbyPmrSpots({ lat: 48.8566, lon: 2.3522 });
    const { searchParams } = calls[0].url;
    assert.match(searchParams.get('where'), /, 500m\)$/);
    assert.equal(searchParams.get('limit'), '100');
    assert.equal(searchParams.get('offset'), '0');
  });

  test('normalizes records in order and drops those without coordinates', async () => {
    respond = () => ({
      ok: true,
      status: 200,
      body: {
        total_count: 42,
        results: [
          record(48.857, 2.353, { id_old: 'first' }),
          { id_old: 'no-coordinates' },
          record(48.858, 2.354),
        ],
      },
    });

    const { totalCount, receivedCount, spots } = await fetchNearbyPmrSpots({ lat: 48.8566, lon: 2.3522, offset: 10 });

    assert.equal(totalCount, 42);
    assert.equal(receivedCount, 3);
    assert.deepEqual(
      spots.map((s) => s.id),
      ['first', 'pmr-48.858000-2.354000-12'],
    );
    assert.equal(spots[0].distanceMeters > 0, true);
  });

  test('falls back to the number of spots when total_count is missing', async () => {
    respond = () => ({ ok: true, status: 200, body: { results: [record(48.857, 2.353)] } });
    const result = await fetchNearbyPmrSpots({ lat: 48.8566, lon: 2.3522 });
    assert.equal(result.totalCount, 1);
  });

  test('returns no spots when results are missing', async () => {
    respond = () => ({ ok: true, status: 200, body: {} });
    assert.deepEqual(await fetchNearbyPmrSpots({ lat: 48.8566, lon: 2.3522 }), { totalCount: 0, receivedCount: 0, spots: [] });
  });

  for (const body of [null, { results: 'oops' }, { results: { length: 2 } }]) {
    test(`returns no spots for the body ${JSON.stringify(body)}`, async () => {
      respond = () => ({ ok: true, status: 200, body });
      assert.deepEqual(await fetchNearbyPmrSpots({ lat: 48.8566, lon: 2.3522 }), { totalCount: 0, receivedCount: 0, spots: [] });
    });
  }

  test('rejects with the HTTP status when the service fails', async () => {
    respond = () => ({ ok: false, status: 503, body: {} });
    await assert.rejects(fetchNearbyPmrSpots({ lat: 48.8566, lon: 2.3522 }), /503/);
  });

  test('aborts the request when the caller aborts', async () => {
    const parent = new AbortController();
    let seenAborted;
    respond = (url, init) => {
      parent.abort();
      seenAborted = init.signal.aborted;
      return { ok: true, status: 200, body: { results: [] } };
    };
    await fetchNearbyPmrSpots({ lat: 48.8566, lon: 2.3522, signal: parent.signal });
    assert.equal(seenAborted, true);
  });

  describe('interruptions', () => {
    // Like the real fetch: rejects with an AbortError as soon as the signal is aborted.
    const untilAborted = (signal) =>
      new Promise((_, reject) => {
        const fail = () => reject(new DOMException('This operation was aborted', 'AbortError'));
        if (signal.aborted) fail();
        else signal.addEventListener('abort', fail, { once: true });
      });
    const silentService = (url, { signal }) => untilAborted(signal);
    const stalledBody = async (url, { signal }) => ({ ok: true, status: 200, json: () => untilAborted(signal) });
    const search = (signal) => fetchNearbyPmrSpots({ lat: 48.8566, lon: 2.3522, signal });
    const searchClosest = (signal) => fetchClosestPmrSpot(48.8566, 2.3522, signal);
    // Lets the pending promise callbacks run, so that the body is being read.
    const settle = () => new Promise((resolve) => setImmediate(resolve));

    const geocode = (signal) => searchParisPlaces('rivoli', signal);

    for (const [name, service, request, timeoutMs] of [
      ['the service never answers', silentService, search, 12000],
      ['the body never finishes', stalledBody, search, 12000],
      ['the closest spot never comes', silentService, searchClosest, 12000],
      ['the address service never answers', silentService, geocode, 6000],
      ['the address list never finishes', stalledBody, geocode, 6000],
    ]) {
      test(`rejects with a TimeoutError after ${timeoutMs / 1000} s when ${name}`, async (t) => {
        t.mock.timers.enable({ apis: ['setTimeout'] });
        globalThis.fetch = service;
        let error;
        const pending = request(new AbortController().signal).catch((err) => {
          error = err;
        });
        await settle();

        t.mock.timers.tick(timeoutMs - 1);
        await settle();
        assert.equal(error, undefined);

        t.mock.timers.tick(1);
        await settle();
        assert.equal(error?.name, 'TimeoutError');
        await pending;
      });

      test(`rejects with an AbortError when the caller aborts while ${name}`, async (t) => {
        t.mock.timers.enable({ apis: ['setTimeout'] });
        globalThis.fetch = service;
        const parent = new AbortController();
        let error;
        request(parent.signal).catch((err) => {
          error = err;
        });
        await settle();

        parent.abort();
        await settle();
        assert.equal(error?.name, 'AbortError');
      });
    }

    test('hands fetch an aborted signal when the caller aborted beforehand', async () => {
      let abortedAtCall;
      globalThis.fetch = (url, { signal }) => {
        abortedAtCall = signal.aborted;
        return signal.aborted ? untilAborted(signal) : Promise.resolve({ ok: true, json: async () => ({}) });
      };
      await assert.rejects(search(AbortSignal.abort()), { name: 'AbortError' });
      assert.equal(abortedAtCall, true);
    });
  });
});

describe('fetchClosestPmrSpot', () => {
  test('asks for the single nearest GIG/GIC spot without a radius', async () => {
    respond = () => ({ ok: true, status: 200, body: { results: [record(48.9, 2.4, { id_old: 'closest' })] } });

    const spot = await fetchClosestPmrSpot(48.8566, 2.3522);

    const { url, init } = calls[0];
    assert.equal(`${url.origin}${url.pathname}`, PARIS_RECORDS_URL);
    assert.equal(url.searchParams.get('where'), 'regpri="GIG/GIC"');
    assert.equal(url.searchParams.get('order_by'), `distance(geo_point_2d, ${POINT})`);
    assert.equal(url.searchParams.get('limit'), '1');
    assert.equal(init.headers.Accept, 'application/json');
    assert.equal(spot.id, 'closest');
    assert.ok(Number.isFinite(spot.distanceMeters));
  });

  test('returns null when there is no result', async () => {
    respond = () => ({ ok: true, status: 200, body: { results: [] } });
    assert.equal(await fetchClosestPmrSpot(48.8566, 2.3522), null);
  });

  test('returns null instead of throwing when the service fails', async () => {
    respond = () => ({ ok: false, status: 500, body: {} });
    assert.equal(await fetchClosestPmrSpot(48.8566, 2.3522), null);
  });

  test('returns null when the service answers with status 0', async () => {
    respond = () => ({ ok: false, status: 0, body: {} });
    assert.equal(await fetchClosestPmrSpot(48.8566, 2.3522), null);
  });

  test('rejects with the network error when there is no answer at all', async () => {
    respond = () => {
      throw new TypeError('Failed to fetch');
    };
    await assert.rejects(fetchClosestPmrSpot(48.8566, 2.3522), { name: 'TypeError', message: 'Failed to fetch' });
  });
});

describe('searchParisPlaces', () => {
  test('queries the IGN completion service restricted to Paris', async () => {
    await searchParisPlaces('  10 rue de Rivoli  ');

    assert.equal(calls.length, 1);
    const { url, init } = calls[0];
    assert.equal(`${url.origin}${url.pathname}`, IGN_COMPLETION_URL);
    assert.equal(url.searchParams.get('text'), '10 rue de Rivoli');
    assert.equal(url.searchParams.get('terr'), '75');
    assert.equal(url.searchParams.get('maximumResponses'), '6');
    assert.equal(init.headers.Accept, 'application/json');
  });

  test('does not call the service for fewer than 3 characters', async () => {
    assert.deepEqual(await searchParisPlaces('  ab '), []);
    assert.equal(calls.length, 0);
  });

  test('maps results to places and drops those without coordinates', async () => {
    respond = () => ({
      ok: true,
      status: 200,
      body: {
        results: [
          { fulltext: '10 Rue de Rivoli, 75004 Paris', kind: 'housenumber', x: 2.36, y: 48.855 },
          { street: 'Rue de Rivoli', kind: 'street', x: 2.34, y: 48.86 },
          { x: 2.35, y: 48.85 },
          { fulltext: 'Hôpital', kind: 'poi', x: 2.3, y: 48.84 },
          { fulltext: 'Sans coordonnées', kind: 'street', x: '2.3', y: 48.84 },
        ],
      },
    });

    assert.deepEqual(await searchParisPlaces('rivoli'), [
      { label: '10 Rue de Rivoli, 75004 Paris', kind: 'Adresse', lat: 48.855, lon: 2.36 },
      { label: 'Rue de Rivoli', kind: 'Voie', lat: 48.86, lon: 2.34 },
      { label: 'rivoli', kind: 'Lieu à Paris', lat: 48.85, lon: 2.35 },
      { label: 'Hôpital', kind: 'Poi', lat: 48.84, lon: 2.3 },
    ]);
  });

  test('returns no places when results is not a list', async () => {
    respond = () => ({ ok: true, status: 200, body: { results: null } });
    assert.deepEqual(await searchParisPlaces('rivoli'), []);
  });

  test('rejects with the HTTP status when the service fails', async () => {
    respond = () => ({ ok: false, status: 502, body: {} });
    await assert.rejects(searchParisPlaces('rivoli'), /502/);
  });
});
