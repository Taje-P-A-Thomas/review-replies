// End-to-end smoke test for this app against a fake Claude API and a Postgres test database.
// Run: TEST_DATABASE_URL=postgres://user:pass@localhost:5432/aip_test npm test
// (skipped when TEST_DATABASE_URL is not set; CI provides a Postgres service).
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { SKIP, req, exportsVercelApp, setup } = require('./helpers');

test('exports its Express app and does not listen when VERCEL is set', () => {
  assert.equal(exportsVercelApp(), 'app');
});

describe('Review replies', { skip: SKIP }, () => {
  /** @type {Awaited<ReturnType<typeof setup>>} */
  let h;
  /** @type {number} */
  let P;
  before(async () => {
    h = await setup();
    ({ port: P } = await h.startApp());
  });
  after(() => h && h.stop());

  test('serves its page, base.css, app.js and /health', async () => {
    const page = await req(P, '/');
    assert.equal(page.status, 200);
    assert.match(page.data, /<!DOCTYPE html>/);
    assert.match(page.data, /Designed and Developed by <strong>Tajé Pierre André Thomas<\/strong>/);
    assert.equal((await req(P, '/base.css')).status, 200);
    assert.equal((await req(P, '/app.js')).status, 200);
  });

  test('drafts a reply in the chosen tone and flags risky wording', async () => {
    h.mock.overrides.push(() => ({ sentiment: 'negative', reply: 'Mike, we can give you a free meal next time.' }));
    const r = await req(P, '/api/reply', {
      method: 'POST',
      body: { reviewId: 'r2', tone: 'professional', length: 'short' },
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.reply.sentiment, 'negative');
    assert.ok(r.data.reply.checks.some((/** @type {{ level: string }} */ c) => c.level === 'bad'));
    assert.ok(h.mock.lastCall().body.output_config);
    assert.equal((await req(P, '/api/reply', { method: 'POST', body: { reviewId: 'nope' } })).status, 404);
  });

  test('add a review, draft all, mark one posted', async () => {
    const invalid = await req(P, '/api/reviews', { method: 'POST', body: { author: 'K', stars: 9, text: 'x' } });
    assert.equal(invalid.status, 400);
    const added = await req(P, '/api/reviews', {
      method: 'POST',
      body: { author: 'Kemar', stars: 4, text: 'Nice jerk chicken' },
    });
    assert.equal(added.status, 201);
    const all = await req(P, '/api/reply-all', { method: 'POST', body: { tone: 'warm' } });
    assert.equal(all.status, 200);
    assert.ok(all.data.drafted >= 1);
    const posted = await req(P, '/api/replies/r1', {
      method: 'PUT',
      body: { reply: 'Thanks Danielle!', status: 'posted' },
    });
    assert.equal(posted.data.reply.status, 'posted');
    assert.equal((await req(P, '/api/reviews/r1', { method: 'DELETE' })).status, 404);
  });

  test('saves from two instances at the same moment are all kept', async () => {
    const { port: other } = await h.startApp();
    const before = (await req(P, '/api/reviews')).data.reviews.length;
    const add = (/** @type {number} */ port, /** @type {number} */ i) =>
      req(port, '/api/reviews', { method: 'POST', body: { author: `Guest ${i}`, stars: 5, text: `Great food ${i}` } });
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => add(i % 2 ? P : other, i)));
    assert.ok(results.every((r) => r.status === 201));
    assert.equal((await req(other, '/api/reviews')).data.reviews.length, before + 10);
    const replies = (await req(P, '/api/reviews')).data.reviews.filter(
      (/** @type {{ reply?: unknown }} */ r) => r.reply,
    );
    assert.ok(replies.length >= 2, 'drafted replies were lost');
  });

  test('reports replies to the dashboard (shared database)', async () => {
    const events = await h.dashboardEvents('review-replies');
    assert.ok(events.some((e) => e.type === 'review_reply'));
  });

  test('every Claude request used the configured model', () => {
    assert.ok(h.mock.calls.length >= 2);
    assert.ok(h.mock.calls.every((c) => c.body.model === 'claude-sonnet-5-5'));
  });
});
