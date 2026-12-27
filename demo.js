// Sample mode for the review reply assistant: answers in place of the Claude API when no API key
// is set. respond(body) gets the exact request the app would send (system prompt with the brand
// voice and the owner's choices, and the review) and returns { json } matching review_reply.
//
// Everything the owner controls is read back from the system prompt, so the sample replies follow
// it: business name, owner, phone, email, sign-off, brand-voice phrases, never-say list, tone,
// length, and the invite / sign-off / contact switches. The eight built-in reviews get hand-written
// replies; pasted reviews get a reply built from what the reviewer actually mentions.
const SAMPLE_REVIEWS = require('./reviews.json');
const { comma } = require('./sample-mode/text');
const { sampleSpec } = require('./sample-mode/built-in-reviews');
const { genericSpec } = require('./sample-mode/pasted-reviews');

// ---------- Reading the request ----------
/**
 * @param {unknown} system
 * @returns {ReplyContext}
 */
function readSystem(system) {
  const s = String(system || '');
  const line = (/** @type {string} */ label) => (s.match(new RegExp(`^${label}:\\s*(.*)$`, 'm')) || [])[1] || '';
  const biz = s.match(/^Business: (.+?) \(([^)]*)\), (.*?)\. Owner: (.*?)\.\s*$/m);
  const contact = line('Contact for problems');
  const [phone, ...rest] = contact.split(/,\s*/);
  const toneLine = line('Tone for this reply');
  const tone = /^Polished/.test(toneLine)
    ? 'professional'
    : /^Light/.test(toneLine)
      ? 'playful'
      : /^Short/.test(toneLine)
        ? 'concise'
        : 'warm';
  const lenLine = line('Length');
  const length = /40 words/.test(lenLine) ? 'short' : /120 words/.test(lenLine) ? 'long' : 'medium';
  const signoff = (s.match(/End with the sign-off "([\s\S]*?)"\./) || [])[1] || '';
  const voice = line('Brand voice');
  const never = [...line('Never use these phrases').matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const location = biz ? biz[3] : '';
  const parts = location
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  const place = parts.length >= 3 ? parts[parts.length - 2] : parts[0] || '';
  const owner = biz ? biz[4] : '';
  return {
    name: biz ? biz[1] : 'our place',
    type: biz ? biz[2] : '',
    place,
    owner,
    ownerFirst: owner.split(/\s+/)[0] || '',
    phone: (phone || '').trim(),
    email: rest.join(', ').trim(),
    voice,
    phrases: [...voice.matchAll(/"([^"]{2,24})"/g)].map((m) => m[1]),
    highlights: line('Things worth mentioning only when relevant').split(/;\s*/).filter(Boolean),
    policies: line('Policies'),
    never,
    tone,
    length,
    invite: /Invite them back when it fits naturally\./.test(s),
    signoff,
    contact: /For complaints, invite them to call or email/.test(s),
  };
}

/** @param {ClaudeMessageParam[]} messages */
function readReview(messages) {
  const c = messages?.[messages.length - 1]?.content;
  const text =
    typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => ('text' in b ? b.text : '') || '').join('\n') : '';
  const author = (text.match(/^Reviewer: (.*)$/m) || [])[1] || 'Anonymous';
  const stars = Number((text.match(/\((\d) of 5\)/) || [])[1]) || 3;
  let body = (text.match(/^Text: ([\s\S]*?)\n<\/review>/m) || [])[1] || '';
  if (body.trim() === '(no text, stars only)') body = '';
  return { author: author.trim(), stars, text: body.trim() };
}

/** @param {string} author */
function firstName(author) {
  const a = String(author || '')
    .replace(/\(.*?\)/g, '')
    .trim();
  if (!a || /^anonymous$/i.test(a)) return '';
  if (/&| and /i.test(a)) {
    const names = a
      .split(/\s*(?:&| and )\s*/i)
      .map((x) => x.split(/\s+/)[0])
      .filter((x) => x && !/\.$/.test(x) && x.length > 1);
    return names.length >= 2 ? `${names[0]} and ${names[1]}` : names[0] || '';
  }
  const w = a.split(/\s+/)[0];
  return w.length > 1 && !/\.$/.test(w) ? w : '';
}

// ---------- Putting a reply together ----------
/** @param {unknown} t */
const words = (t) => String(t).split(/\s+/).filter(Boolean).length;
/** @type {Record<string, number>} */
const TARGET = { short: 40, medium: 80, long: 120 };
/**
 * The wording for a tone.
 * @param {ToneText | null | undefined} v
 * @param {string} tone
 * @returns {string}
 */
const pick = (v, tone) =>
  v && typeof v === 'object'
    ? (/** @type {Record<string, string | undefined>} */ (v)[tone] ?? v.default ?? v.warm ?? '')
    : v || '';

/**
 * spec: { open, body: [{ t, p }], close?, isComplaint, contactLine?, inviteLine? }
 * Text values can be strings or { warm, professional, playful, concise, default } objects.
 * @param {ReplySpec} spec
 * @param {ReplyContext} ctx
 */
function compose(spec, ctx) {
  const { tone } = ctx;
  const target = TARGET[ctx.length];
  const open = safeOpen(pick(spec.open, tone), ctx);
  const contact =
    spec.isComplaint && ctx.contact && (ctx.phone || ctx.email)
      ? pick(spec.contactLine, tone) ||
        `Please call me on ${ctx.phone}${ctx.email ? ` or email ${ctx.email}` : ''} so we can talk it through properly.`
      : spec.isComplaint && spec.privateAsk
        ? pick(spec.privateAsk, tone)
        : '';
  const invite = ctx.invite && spec.inviteLine ? pick(spec.inviteLine, tone) : '';
  const closer = spec.close ? pick(spec.close, tone) : '';
  const sign = ctx.signoff ? ctx.signoff : '';

  const body = (spec.body || []).map((b, i) => ({ i, t: pick(b.t ?? b, tone), p: b.p ?? i })).filter((b) => b.t);
  const fixed = words(open) + words(contact) + words(sign);
  let budget = target - fixed;
  const maxSentences = tone === 'concise' ? 1 : Infinity;
  const chosen = [];
  for (const b of [...body].sort((a, z) => a.p - z.p)) {
    if (chosen.length >= maxSentences) break;
    if (!chosen.length || words(b.t) <= budget + 6) {
      chosen.push(b);
      budget -= words(b.t);
    }
  }
  chosen.sort((a, z) => a.i - z.i);
  const extras = [];
  if (invite && (tone !== 'concise' || !contact) && (words(invite) <= budget + 8 || ctx.length !== 'short')) {
    extras.push(invite);
    budget -= words(invite);
  }
  if (closer && tone !== 'concise' && tone !== 'professional' && words(closer) <= budget + 4) extras.push(closer);
  let text = [open, ...chosen.map((b) => b.t), contact, ...extras].filter(Boolean).join(' ');
  text = scrub(text, ctx.never);
  return sign ? `${text}\n\n${sign}` : text;
}

// Keep a greeting even when the usual opening uses a phrase from the never-say list.
/**
 * @param {string} open
 * @param {ReplyContext} ctx
 */
function safeOpen(open, ctx) {
  const bad = (/** @type {string} */ x) => (ctx.never || []).some((p) => x.toLowerCase().includes(p.toLowerCase()));
  if (!bad(open)) return open;
  return (
    [
      `Thanks${comma(ctx.first)}!`,
      `Thank you for the review${comma(ctx.first)}.`,
      `Hi${ctx.first ? ` ${ctx.first}` : ''}, we appreciate you taking the time to write.`,
    ].find((x) => !bad(x)) || ''
  );
}

// Drop any sentence that uses a phrase from the never-say list.
/**
 * @param {string} text
 * @param {string[]} never
 */
function scrub(text, never) {
  if (!never?.length) return text;
  const bad = (/** @type {string} */ s) => never.some((p) => s.toLowerCase().includes(p.toLowerCase()));
  if (!bad(text)) return text;
  return text
    .split(/(?<=[.!?])\s+/)
    .filter((s) => !bad(s))
    .join(' ');
}

// Spanish and French reviews get a reply in the same language (kept simple in sample mode).
/**
 * @param {string} lang
 * @param {{ stars: number }} review
 * @param {ReplyContext} ctx
 */
function foreignReply(lang, review, ctx) {
  const f = ctx.first;
  const pos = review.stars >= 4;
  if (lang === 'Spanish') {
    const parts = [
      pos ? `¡Muchas gracias${comma(f)}!` : `Gracias por contarnos su experiencia${comma(f)}.`,
      pos
        ? `Nos alegra mucho que haya disfrutado su visita a ${ctx.name}.`
        : 'Lamentamos que la visita no haya sido lo que esperaba.',
    ];
    if (!pos && ctx.contact && ctx.phone) parts.push(`Por favor llámenos al ${ctx.phone} para conversarlo en privado.`);
    if (ctx.invite)
      parts.push(pos ? '¡Esperamos verle de nuevo pronto!' : 'Esperamos tener otra oportunidad de atenderle.');
    return parts.join(' ') + (ctx.signoff ? `\n\n${ctx.signoff}` : '');
  }
  const parts = [
    pos ? `Merci beaucoup${comma(f)} !` : `Merci d'avoir partagé votre expérience${comma(f)}.`,
    pos
      ? `Nous sommes ravis que vous ayez apprécié votre visite chez ${ctx.name}.`
      : "Nous sommes désolés que votre visite n'ait pas été à la hauteur.",
  ];
  if (!pos && ctx.contact && ctx.phone) parts.push(`N'hésitez pas à nous appeler au ${ctx.phone} pour en parler.`);
  if (ctx.invite) parts.push(pos ? 'Au plaisir de vous revoir bientôt !' : 'Nous espérons vous accueillir à nouveau.');
  return parts.join(' ') + (ctx.signoff ? `\n\n${ctx.signoff}` : '');
}

/**
 * @param {ReplySpec} spec
 * @param {ReplyContext} ctx
 */
function shortVersion(spec, ctx) {
  // One or two sentences: the opening plus the most important point (or the contact ask).
  const tone = ctx.tone === 'concise' ? 'concise' : ctx.tone;
  const open = safeOpen(pick(spec.open, tone), ctx);
  if (spec.analysis.suspicious) return ctx.signoff ? `${open} – ${ctx.signoff}` : open;
  const top = (spec.body || [])
    .map((b, i) => ({ t: pick(b.t ?? b, 'concise') || pick(b.t ?? b, tone), p: b.p ?? i }))
    .filter((b) => b.t)
    .sort((a, z) => a.p - z.p)[0];
  let second = '';
  if (spec.isComplaint) {
    second =
      ctx.contact && ctx.phone
        ? `Please call us on ${ctx.phone} so we can make this right.`
        : 'Please get in touch with us directly so we can talk it through.';
    if (spec.analysis.needs_owner_attention)
      second =
        ctx.contact && ctx.phone
          ? `Please contact us directly on ${ctx.phone} so we can talk privately.`
          : 'Please contact us directly so we can talk privately.';
  } else if (top && words(top.t) < 22) second = top.t;
  else if (ctx.invite) second = 'Hope to see you again soon.';
  let text = scrub([open, second].filter(Boolean).join(' '), ctx.never);
  if (words(text) > 45) text = open;
  return ctx.signoff ? `${text} ${ctx.signoff.split(/\s+/).length <= 6 ? `– ${ctx.signoff}` : ''}`.trim() : text;
}

/**
 * @param {ClaudeRequest} body
 * @returns {SampleOutput}
 */
function respond(body) {
  const ctx = readSystem(body.system);
  const review = readReview(body.messages);
  ctx.first = firstName(review.author);
  const match = SAMPLE_REVIEWS.find((r) => r.author === review.author && (r.text || '').trim() === review.text);
  const spec = (match ? sampleSpec(match.id, ctx) : null) || genericSpec(review, ctx);
  const a = spec.analysis;
  const lang = a.language;
  let reply;
  if (lang === 'Spanish' || lang === 'French') reply = foreignReply(lang, review, ctx);
  else reply = compose(spec, spec.forceShort ? { ...ctx, length: 'short' } : ctx);
  if (!reply.trim()) reply = `Thank you for your review${comma(ctx.first)}.`;
  const short =
    lang === 'Spanish' || lang === 'French'
      ? reply
          .split('\n')[0]
          .split(/(?<=[.!?])\s+/)
          .slice(0, 2)
          .join(' ')
      : shortVersion(spec, ctx);
  return {
    json: {
      sentiment: a.sentiment,
      topics: a.topics.slice(0, 4),
      language: a.language,
      needs_owner_attention: !!a.needs_owner_attention,
      attention_reason: a.attention_reason || '',
      suspicious: !!a.suspicious,
      reply,
      short_reply: short,
      private_note: a.private_note || '',
    },
  };
}

module.exports = { respond };
