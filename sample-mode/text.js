// Small wording helpers for the review reply assistant's sample mode (demo.js).
/** @param {string | undefined} n */
const comma = (n) => (n ? `, ${n}` : '');

/** @param {ReplyContext} ctx */
const voiceWord = (ctx, fallback = '') => {
  const p = ctx.phrases.find((x) => /bless|respect|big up|nuff|one love|cheers/i.test(x)) || ctx.phrases[0];
  return p ? `${p.replace(/[.!]+$/, '')}!` : fallback;
};

module.exports = { comma, voiceWord };
