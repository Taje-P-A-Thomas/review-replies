// Small wording helpers for the review reply assistant's sample mode (demo.js).
const comma = (n) => (n ? `, ${n}` : '');

const voiceWord = (ctx, fallback = '') => {
  const p = ctx.phrases.find((x) => /bless|respect|big up|nuff|one love|cheers/i.test(x)) || ctx.phrases[0];
  return p ? `${p.replace(/[.!]+$/, '')}!` : fallback;
};

module.exports = { comma, voiceWord };
