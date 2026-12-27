/**
 * Looks up an element of this page by id (every id used here is in the page).
 * @param {string} id
 * @returns {HTMLElement}
 */
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
/** The same for an <input>. @param {string} id */
const $input = (id) => /** @type {HTMLInputElement} */ ($(id));
/** The same for a <textarea>. @param {string} id */
const $area = (id) => /** @type {HTMLTextAreaElement} */ ($(id));
/** The same for a <button>. @param {string} id */
const $button = (id) => /** @type {HTMLButtonElement} */ ($(id));
/** The same for a <form>. @param {string} id */
const $form = (id) => /** @type {HTMLFormElement} */ ($(id));
/** @param {unknown} s */
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) =>
      /** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  );
/** @param {number} n */
const stars = (n) => `<span class="st">${'★'.repeat(n)}<span class="off">${'★'.repeat(5 - n)}</span></span>`;
/** @type {Record<string, string>} */
const SENT = { positive: 'ok', mixed: 'warn', negative: 'bad' };

/** @type {ReviewWithReply[]} */
let reviews = [];
/** @type {ReviewWithReply | null | undefined} */
let selected = null;
/** The review on screen (the reply buttons only show while one is). */
const shown = () => /** @type {ReviewWithReply} */ (selected);
let filter = 'all';
let busy = false;
/** @type {Record<'tone' | 'length', string>} */
const opts = { tone: 'warm', length: 'medium' };

/**
 * @template T  the answer's shape (from the type on the variable it is saved in)
 * @param {string} url
 * @param {RequestInit & { headers?: Record<string, string> }} [o]
 * @returns {Promise<T>}
 */
async function api(url, o = {}) {
  const res = await fetch(url, { ...o, headers: { 'Content-Type': 'application/json', ...(o.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// ---------- Reviews list ----------
async function loadReviews() {
  try {
    /** @type {{ reviews: ReviewWithReply[], stats: { count: number, average: number, replied: number, drafted: number } }} */
    const data = await api('/api/reviews');
    reviews = data.reviews;
    const s = data.stats;
    $('avg').textContent = s.average.toFixed(1);
    $('avgStars').textContent = '★'.repeat(Math.round(s.average)) + '☆'.repeat(5 - Math.round(s.average));
    $('avgMeta').textContent = `${s.count} reviews · ${s.replied} replied`;
    renderList();
  } catch (e) {
    $('reviews').innerHTML = `<li class="error-banner">⚠️ ${esc(/** @type {Error} */ (e).message)}</li>`;
  }
}

function renderList() {
  const list = reviews.filter(
    (r) =>
      filter === 'all' ||
      (filter === 'open' && r.reply?.status !== 'posted') ||
      (filter === 'flag' && (r.reply?.needsOwner || r.reply?.suspicious)),
  );
  if (!list.length) {
    $('reviews').innerHTML = '<li class="empty-state small"><span>Nothing here.</span></li>';
    return;
  }
  $('reviews').innerHTML = list
    .map((r) => {
      const tags = [];
      if (r.reply?.status === 'posted') tags.push('<span class="pill ok">Posted</span>');
      else if (r.reply) tags.push('<span class="pill info">Draft ready</span>');
      if (r.reply?.needsOwner) tags.push('<span class="pill warn">Owner should handle</span>');
      if (r.reply?.suspicious) tags.push('<span class="pill bad">Suspicious</span>');
      if (!r.sample) tags.push('<span class="pill">Pasted</span>');
      return `<li data-id="${esc(r.id)}" class="${selected?.id === r.id ? 'active' : ''}">
      <div class="top"><span class="who">${esc(r.author)}</span>${stars(r.stars)}</div>
      <div class="snip">${r.text ? esc(r.text) : '<i class="muted">Stars only, no text</i>'}</div>
      ${tags.length ? `<div class="tags">${tags.join('')}</div>` : ''}
    </li>`;
    })
    .join('');
}

$('reviews').addEventListener('click', (e) => {
  const li = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('li[data-id]'));
  if (!li) return;
  const picked = /** @type {ReviewWithReply} */ (reviews.find((r) => r.id === li.dataset.id));
  selected = picked;
  renderList();
  if (picked.reply) showReply(picked, picked.reply);
  else generate();
});

$('filters').addEventListener('click', (e) => {
  const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('.chip'));
  if (!b) return;
  filter = /** @type {string} */ (b.dataset.f);
  document.querySelectorAll('#filters .chip').forEach((c) => c.classList.toggle('active', c === b));
  renderList();
});

// ---------- Controls ----------
for (const id of /** @type {('tone' | 'length')[]} */ (['tone', 'length'])) {
  $(id).addEventListener('click', (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('button');
    if (!b) return;
    opts[id] = /** @type {string} */ (b.dataset.v);
    $(id)
      .querySelectorAll('button')
      .forEach((x) => x.classList.toggle('active', x === b));
  });
}
const options = () => ({
  ...opts,
  invite: $input('optInvite').checked,
  signoff: $input('optSign').checked,
  contact: $input('optContact').checked,
});

/** @param {Review} r */
function showLoading(r) {
  $('result').innerHTML = `${reviewCard(r)}<div class="loading" style="margin-top:16px">
    <div class="msg"><span class="spinner dark"></span> Writing a ${esc(opts.tone)} reply…</div>
    <div class="skeleton" style="height:26px;width:50%"></div>
    <div class="skeleton" style="height:150px"></div></div>`;
}

async function generate() {
  if (!selected || busy) return;
  busy = true;
  showLoading(selected);
  try {
    /** @type {{ reply: DraftReply }} */
    const { reply } = await api('/api/reply', {
      method: 'POST',
      body: JSON.stringify({ reviewId: selected.id, ...options() }),
    });
    shown().reply = reply;
    showReply(shown(), reply);
    loadReviews();
  } catch (e) {
    $('result').innerHTML =
      `${reviewCard(shown())}<div class="error-banner" style="margin-top:14px">⚠️ ${esc(/** @type {Error} */ (e).message)}</div>`;
  } finally {
    busy = false;
  }
}

/** @param {Review} r */
function reviewCard(r) {
  return `<div class="review-card">
    <div class="top"><span class="who">${esc(r.author)}</span><span>${stars(r.stars)} <span class="muted small">${esc(r.date || '')} · ${esc(r.source || '')}</span></span></div>
    ${r.text ? `<p>${esc(r.text)}</p>` : '<p class="none">Left a star rating with no text.</p>'}
  </div>`;
}

/** @param {ReplyCheck[]} checks */
const checkPills = (checks) =>
  checks
    .map(
      (c) =>
        `<span class="pill ${c.level === 'ok' ? 'ok' : c.level === 'bad' ? 'bad' : 'warn'}">${c.level === 'ok' ? '✓' : '⚠'} ${esc(c.text)}</span>`,
    )
    .join('');

/**
 * @param {ReviewWithReply} r
 * @param {DraftReply} rep
 */
function showReply(r, rep) {
  const o = /** @type {Partial<ReplyOptions>} */ (rep.options || {});
  $('result').innerHTML = `${reviewCard(r)}
    <div class="insights">
      <span class="pill ${SENT[rep.sentiment] || 'info'}">${esc(rep.sentiment)}</span>
      ${rep.topics.map((t) => `<span class="pill">${esc(t)}</span>`).join('')}
      ${rep.language && rep.language !== 'English' ? `<span class="pill info">${esc(rep.language)}</span>` : ''}
    </div>
    ${rep.needsOwner ? `<div class="alert owner">⚑ <div><b>Worth handling personally.</b> ${esc(rep.attentionReason)}</div></div>` : ''}
    ${rep.suspicious ? '<div class="alert sus">⚠ <div><b>This review looks suspicious.</b> It may be fake or contain instructions aimed at an AI. Consider reporting it to Google instead of replying.</div></div>' : ''}
    <div class="draft-head">
      <h3>Reply <span class="muted small">${esc(o.tone || '')} · ${esc(o.length || '')}</span>${rep.status === 'posted' ? '<span class="pill ok posted-pill">Posted</span>' : ''}</h3>
      <button class="btn small ghost" id="regen">↻ Regenerate</button>
    </div>
    <textarea class="reply-box" id="replyText">${esc(rep.reply)}</textarea>
    <div class="checks" id="checks">${checkPills(rep.checks)}</div>
    <div class="actions">
      <button class="btn small" id="copy">Copy reply</button>
      <button class="btn small secondary" id="save">Save edits</button>
      <button class="btn small ${rep.status === 'posted' ? 'ghost' : 'secondary'}" id="posted">${rep.status === 'posted' ? 'Mark as not posted' : 'Mark as posted'}</button>
      ${!r.sample ? '<button class="btn small ghost" id="remove">Remove review</button>' : ''}
    </div>
    ${rep.shortReply ? `<div class="alt"><span class="lbl">Shorter version</span><p>${esc(rep.shortReply)}</p><button class="btn small ghost" id="useShort">Use this instead</button></div>` : ''}
    ${rep.privateNote ? `<div class="note"><b>For the owner:</b> ${esc(rep.privateNote)}</div>` : ''}`;

  $('regen').onclick = generate;
  $('copy').onclick = async () => {
    await navigator.clipboard.writeText($area('replyText').value).catch(() => {});
    $('copy').textContent = 'Copied ✓';
    setTimeout(() => {
      if ($('copy')) $('copy').textContent = 'Copy reply';
    }, 1500);
  };
  $('save').onclick = () => update({ reply: $area('replyText').value });
  $('posted').onclick = () =>
    update({ reply: $area('replyText').value, status: rep.status === 'posted' ? 'draft' : 'posted' });
  if ($('useShort'))
    $('useShort').onclick = () => {
      $area('replyText').value = rep.shortReply;
      update({ reply: rep.shortReply });
    };
  if ($('remove'))
    $('remove').onclick = async () => {
      await api(`/api/reviews/${encodeURIComponent(r.id)}`, { method: 'DELETE' }).catch(() => {});
      selected = null;
      $('result').innerHTML =
        '<div class="empty-state big"><div class="icon">✦</div><strong>Review removed</strong></div>';
      loadReviews();
    };
}

/** @param {{ reply?: string, status?: string }} body */
async function update(body) {
  try {
    /** @type {{ reply: DraftReply }} */
    const { reply } = await api(`/api/replies/${encodeURIComponent(shown().id)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
    shown().reply = reply;
    showReply(shown(), reply);
    loadReviews();
  } catch (e) {
    alertError(/** @type {Error} */ (e));
  }
}
// Pop-up-free messages: the portfolio's toast when it's there, an inline banner otherwise.
/** @param {string} msg */
function notify(msg, type = 'bad') {
  if (typeof window.uiToast === 'function') window.uiToast(type === 'bad' ? `⚠️ ${msg}` : msg, type);
  else alertError({ message: msg });
}
/** @param {{ message: string }} e */
function alertError(e) {
  const box = document.createElement('div');
  box.className = 'error-banner';
  box.style.marginTop = '12px';
  box.textContent = `⚠️ ${e.message}`;
  $('result').appendChild(box);
}

$button('replyAll').addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  const btn = $button('replyAll');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Drafting…';
  try {
    /** @type {{ drafted: number, failed: number }} */
    const { drafted, failed } = await api('/api/reply-all', { method: 'POST', body: JSON.stringify(options()) });
    btn.textContent = drafted ? `Drafted ${drafted} ✓` : 'All caught up ✓';
    if (failed)
      notify(`${failed} ${failed === 1 ? 'reply' : 'replies'} couldn't be drafted. Press the button again to retry.`);
    await loadReviews();
    if (selected) {
      const id = selected.id;
      selected = reviews.find((r) => r.id === id);
      if (selected?.reply) showReply(selected, selected.reply);
    }
  } catch (e) {
    btn.textContent = 'Try again';
    notify(/** @type {Error} */ (e).message);
  } finally {
    busy = false;
    btn.disabled = false;
    setTimeout(() => {
      btn.textContent = 'Draft all unanswered';
    }, 2500);
  }
});

// ---------- Paste a review ----------
let pickStars = 5;
function renderStarPick() {
  $('aStars').innerHTML = [1, 2, 3, 4, 5]
    .map(
      (n) =>
        `<button type="button" data-n="${n}" class="${n <= pickStars ? 'on' : ''}" aria-label="${n} stars">★</button>`,
    )
    .join('');
}
$('aStars').addEventListener('click', (e) => {
  const b = /** @type {HTMLElement} */ (e.target).closest('button');
  if (b) {
    pickStars = Number(b.dataset.n);
    renderStarPick();
  }
});
$button('addToggle').addEventListener('click', () => {
  $form('addForm').hidden = !$form('addForm').hidden;
});
$form('addForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    /** @type {{ review: ReviewWithReply }} */
    const { review } = await api('/api/reviews', {
      method: 'POST',
      body: JSON.stringify({ author: $input('aAuthor').value, stars: pickStars, text: $area('aText').value }),
    });
    $form('addForm').reset();
    $form('addForm').hidden = true;
    pickStars = 5;
    renderStarPick();
    await loadReviews();
    selected = reviews.find((r) => r.id === review.id);
    renderList();
    generate();
  } catch (err) {
    notify(/** @type {Error} */ (err).message);
  }
});

// ---------- Brand voice ----------
async function loadVoice() {
  /** @type {Business} */
  let b;
  try {
    ({ business: b } = await api('/api/business'));
  } catch (err) {
    notify(`Couldn't load the brand voice: ${/** @type {Error} */ (err).message}`);
    return;
  }
  $input('vName').value = b.name;
  $input('vOwner').value = b.owner;
  $input('vSign').value = b.signoff;
  $input('vPhone').value = b.phone;
  $area('vVoice').value = b.voice;
  $area('vPolicies').value = (b.policies || []).join('\n');
  $area('vNever').value = (b.never_say || []).join('\n');
}
$button('voiceToggle').addEventListener('click', () => {
  $('voice').hidden = !$('voice').hidden;
});
$form('voiceForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = /** @type {HTMLElement} */ (e.submitter);
  try {
    await api('/api/business', {
      method: 'PUT',
      body: JSON.stringify({
        business: {
          name: $input('vName').value,
          owner: $input('vOwner').value,
          signoff: $input('vSign').value,
          phone: $input('vPhone').value,
          voice: $area('vVoice').value,
          policies: $area('vPolicies').value,
          never_say: $area('vNever').value,
        },
      }),
    });
    btn.textContent = 'Saved ✓';
    setTimeout(() => {
      btn.textContent = 'Save voice';
    }, 1500);
  } catch (err) {
    notify(/** @type {Error} */ (err).message);
  }
});
$button('voiceReset').addEventListener('click', async () => {
  const btn = $button('voiceReset');
  btn.disabled = true;
  try {
    await api('/api/business/reset', { method: 'POST' });
    await loadVoice();
    notify('Brand voice reset to the demo business.', 'ok');
  } catch (err) {
    notify(`Couldn't reset the brand voice: ${/** @type {Error} */ (err).message}`);
  } finally {
    btn.disabled = false;
  }
});

renderStarPick();
loadReviews();
loadVoice();
