/**
 * Looks up an element by id. Returns `any` on purpose: the page uses many kinds of element
 * (inputs, buttons, panels), each checked where it is used.
 * @param {string} id
 * @returns {any}
 */
const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const stars = (n) => `<span class="st">${'★'.repeat(n)}<span class="off">${'★'.repeat(5 - n)}</span></span>`;
const SENT = { positive: 'ok', mixed: 'warn', negative: 'bad' };

let reviews = [];
let selected = null;
let filter = 'all';
let busy = false;
const opts = { tone: 'warm', length: 'medium' };

async function api(url, o = {}) {
  const res = await fetch(url, { ...o, headers: { 'Content-Type': 'application/json', ...(o.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// ---------- Reviews list ----------
async function loadReviews() {
  try {
    const data = await api('/api/reviews');
    reviews = data.reviews;
    const s = data.stats;
    $('avg').textContent = s.average.toFixed(1);
    $('avgStars').textContent = '★'.repeat(Math.round(s.average)) + '☆'.repeat(5 - Math.round(s.average));
    $('avgMeta').textContent = `${s.count} reviews · ${s.replied} replied`;
    renderList();
  } catch (e) {
    $('reviews').innerHTML = `<li class="error-banner">⚠️ ${esc(e.message)}</li>`;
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
  const li = e.target.closest('li[data-id]');
  if (!li) return;
  selected = reviews.find((r) => r.id === li.dataset.id);
  renderList();
  if (selected.reply) showReply(selected, selected.reply);
  else generate();
});

$('filters').addEventListener('click', (e) => {
  const b = e.target.closest('.chip');
  if (!b) return;
  filter = b.dataset.f;
  document.querySelectorAll('#filters .chip').forEach((c) => c.classList.toggle('active', c === b));
  renderList();
});

// ---------- Controls ----------
for (const id of ['tone', 'length']) {
  $(id).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    opts[id] = b.dataset.v;
    $(id)
      .querySelectorAll('button')
      .forEach((x) => x.classList.toggle('active', x === b));
  });
}
const options = () => ({
  ...opts,
  invite: $('optInvite').checked,
  signoff: $('optSign').checked,
  contact: $('optContact').checked,
});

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
    const { reply } = await api('/api/reply', {
      method: 'POST',
      body: JSON.stringify({ reviewId: selected.id, ...options() }),
    });
    selected.reply = reply;
    showReply(selected, reply);
    loadReviews();
  } catch (e) {
    $('result').innerHTML =
      `${reviewCard(selected)}<div class="error-banner" style="margin-top:14px">⚠️ ${esc(e.message)}</div>`;
  } finally {
    busy = false;
  }
}

function reviewCard(r) {
  return `<div class="review-card">
    <div class="top"><span class="who">${esc(r.author)}</span><span>${stars(r.stars)} <span class="muted small">${esc(r.date || '')} · ${esc(r.source || '')}</span></span></div>
    ${r.text ? `<p>${esc(r.text)}</p>` : '<p class="none">Left a star rating with no text.</p>'}
  </div>`;
}

const checkPills = (checks) =>
  checks
    .map(
      (c) =>
        `<span class="pill ${c.level === 'ok' ? 'ok' : c.level === 'bad' ? 'bad' : 'warn'}">${c.level === 'ok' ? '✓' : '⚠'} ${esc(c.text)}</span>`,
    )
    .join('');

function showReply(r, rep) {
  const o = rep.options || {};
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
    await navigator.clipboard.writeText($('replyText').value).catch(() => {});
    $('copy').textContent = 'Copied ✓';
    setTimeout(() => {
      if ($('copy')) $('copy').textContent = 'Copy reply';
    }, 1500);
  };
  $('save').onclick = () => update({ reply: $('replyText').value });
  $('posted').onclick = () =>
    update({ reply: $('replyText').value, status: rep.status === 'posted' ? 'draft' : 'posted' });
  if ($('useShort'))
    $('useShort').onclick = () => {
      $('replyText').value = rep.shortReply;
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

async function update(body) {
  try {
    const { reply } = await api(`/api/replies/${encodeURIComponent(selected.id)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
    selected.reply = reply;
    showReply(selected, reply);
    loadReviews();
  } catch (e) {
    alertError(e);
  }
}
// Pop-up-free messages: the portfolio's toast when it's there, an inline banner otherwise.
function notify(msg, type = 'bad') {
  if (typeof window.uiToast === 'function') window.uiToast(type === 'bad' ? `⚠️ ${msg}` : msg, type);
  else alertError({ message: msg });
}
function alertError(e) {
  const box = document.createElement('div');
  box.className = 'error-banner';
  box.style.marginTop = '12px';
  box.textContent = `⚠️ ${e.message}`;
  $('result').appendChild(box);
}

$('replyAll').addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  const btn = $('replyAll');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Drafting…';
  try {
    const { drafted, failed } = await api('/api/reply-all', { method: 'POST', body: JSON.stringify(options()) });
    btn.textContent = drafted ? `Drafted ${drafted} ✓` : 'All caught up ✓';
    if (failed)
      notify(`${failed} ${failed === 1 ? 'reply' : 'replies'} couldn't be drafted. Press the button again to retry.`);
    await loadReviews();
    if (selected) {
      selected = reviews.find((r) => r.id === selected.id);
      if (selected?.reply) showReply(selected, selected.reply);
    }
  } catch (e) {
    btn.textContent = 'Try again';
    notify(e.message);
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
  const b = e.target.closest('button');
  if (b) {
    pickStars = Number(b.dataset.n);
    renderStarPick();
  }
});
$('addToggle').addEventListener('click', () => {
  $('addForm').hidden = !$('addForm').hidden;
});
$('addForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const { review } = await api('/api/reviews', {
      method: 'POST',
      body: JSON.stringify({ author: $('aAuthor').value, stars: pickStars, text: $('aText').value }),
    });
    $('addForm').reset();
    $('addForm').hidden = true;
    pickStars = 5;
    renderStarPick();
    await loadReviews();
    selected = reviews.find((r) => r.id === review.id);
    renderList();
    generate();
  } catch (err) {
    notify(err.message);
  }
});

// ---------- Brand voice ----------
async function loadVoice() {
  let b;
  try {
    ({ business: b } = await api('/api/business'));
  } catch (err) {
    notify(`Couldn't load the brand voice: ${err.message}`);
    return;
  }
  $('vName').value = b.name;
  $('vOwner').value = b.owner;
  $('vSign').value = b.signoff;
  $('vPhone').value = b.phone;
  $('vVoice').value = b.voice;
  $('vPolicies').value = (b.policies || []).join('\n');
  $('vNever').value = (b.never_say || []).join('\n');
}
$('voiceToggle').addEventListener('click', () => {
  $('voice').hidden = !$('voice').hidden;
});
$('voiceForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.submitter;
  try {
    await api('/api/business', {
      method: 'PUT',
      body: JSON.stringify({
        business: {
          name: $('vName').value,
          owner: $('vOwner').value,
          signoff: $('vSign').value,
          phone: $('vPhone').value,
          voice: $('vVoice').value,
          policies: $('vPolicies').value,
          never_say: $('vNever').value,
        },
      }),
    });
    btn.textContent = 'Saved ✓';
    setTimeout(() => {
      btn.textContent = 'Save voice';
    }, 1500);
  } catch (err) {
    notify(err.message);
  }
});
$('voiceReset').addEventListener('click', async () => {
  const btn = $('voiceReset');
  btn.disabled = true;
  try {
    await api('/api/business/reset', { method: 'POST' });
    await loadVoice();
    notify('Brand voice reset to the demo business.', 'ok');
  } catch (err) {
    notify(`Couldn't reset the brand voice: ${err.message}`);
  } finally {
    btn.disabled = false;
  }
});

renderStarPick();
loadReviews();
loadVoice();
