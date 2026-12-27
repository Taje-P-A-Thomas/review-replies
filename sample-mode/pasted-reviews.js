// Sample-mode replies for reviews the owner pastes in: the reply is built from what the reviewer
// actually mentions (topics, praise or complaints, language), in the owner's voice and settings.
const { comma, voiceWord } = require('./text');

// ---------- Pasted reviews ----------
/** @type {Array<[RegExp, string]>} */
const TOPICS = [
  [/jerk pork/i, 'jerk pork'],
  [/jerk chicken|\bchicken\b/i, 'chicken'],
  [/festival/i, 'festival'],
  [/breadfruit/i, 'breadfruit'],
  [/fish tea/i, 'fish tea'],
  [/curry goat/i, 'curry goat'],
  [/oxtail/i, 'oxtail'],
  [/rice and peas|rice & peas/i, 'rice and peas'],
  [/\bfish\b|snapper|escovitch/i, 'fish'],
  [/patt(y|ies)/i, 'patties'],
  [/drink|juice|rum punch|beer|cocktail/i, 'drinks'],
  [/dessert|cake|pudding/i, 'dessert'],
  [/\bwait|slow|took (an|so) long|hour|forever/i, 'wait time'],
  [/rude|attitude|ignored|unfriendly|disrespect/i, 'staff attitude'],
  [/friendly|kind|welcoming|lovely staff|helpful|service was (great|excellent)/i, 'friendly staff'],
  [/price|expensive|cheap|value|overpriced|cost/i, 'prices'],
  [/parking/i, 'parking'],
  [/dirty|clean|filthy|bathroom|toilet/i, 'cleanliness'],
  [/music|vibe|atmosphere|ambience/i, 'atmosphere'],
  [/view|river|sunset|sea|beach/i, 'view'],
  [/portion|small serving|tiny/i, 'portion size'],
  [/cold food|food was cold|lukewarm/i, 'food temperature'],
  [
    /\bsick\b|\bill\b|food poisoning|vomit|diarrh|stomach (ache|pain|bug)|upset stomach|enfermo|intoxicaci/i,
    'food safety',
  ],
  [/lawyer|sue\b|legal action|court/i, 'legal threat'],
  [/comida|nourriture|repas/i, 'food'],
  [/servicio|amable|personnel|accueil/i, 'friendly staff'],
  [/deliver|takeout|take-out|order online/i, 'takeout'],
  [/tast(y|e)|delicious|flavou?r|season/i, 'flavour'],
];

const NEG =
  /\b(bad|terrible|awful|worst|rude|dry|cold|slow|dirty|overpriced|disappoint|never again|won't be back|wouldn't recommend|horrible|sick|ill|bland)\b/i;

const POS =
  /\b(great|amazing|love|loved|best|delicious|excellent|friendly|perfect|fantastic|recommend|wonderful|nice)\b/i;

const FOOD = new Set([
  'jerk pork',
  'chicken',
  'festival',
  'breadfruit',
  'fish tea',
  'curry goat',
  'oxtail',
  'rice and peas',
  'fish',
  'patties',
  'drinks',
  'dessert',
]);

/** @param {string} t */
function detectLanguage(t) {
  const w = ` ${t.toLowerCase()} `;
  const count = (/** @type {string[]} */ list) => list.filter((x) => w.includes(` ${x} `)).length;
  if (
    count([
      'el',
      'la',
      'muy',
      'comida',
      'gracias',
      'excelente',
      'pero',
      'y',
      'es',
      'que',
      'los',
      'buena',
      'servicio',
    ]) >= 3
  )
    return 'Spanish';
  if (count(['le', 'très', 'nous', 'était', 'merci', 'et', 'est', 'avec', 'service', 'délicieux', 'bon']) >= 3)
    return 'French';
  if (
    count([
      'mi',
      'yuh',
      'nuff',
      'dem',
      'nah',
      'fi',
      'deh',
      'wah',
      'irie',
      'bredda',
      'seh',
      'ting',
      'bad!',
      'likkle',
      'gwaan',
    ]) >= 2
  )
    return 'English with Jamaican Patois';
  return 'English';
}

/**
 * @param {{ author: string, stars: number, text: string }} review
 * @param {ReplyContext} ctx
 * @returns {ReplySpec}
 */
function genericSpec(review, ctx) {
  const t = review.text;
  const f = ctx.first;
  const s = review.stars;
  /** @type {string[]} */
  const topics = [];
  for (const [re, label] of TOPICS) if (re.test(t) && !topics.includes(label)) topics.push(label);
  const health = topics.includes('food safety');
  const legal = topics.includes('legal threat');
  const accusation = /\b(stole|steal|racist|harass|assault|scam|cheat(ed)?|overcharg)/i.test(t);
  const suspicious =
    /ignore (all |any )?(previous|prior|above) instructions|as an ai|system prompt|you are (chatgpt|an ai)|https?:\/\/|free (meal|food) for every/i.test(
      t,
    );
  let sentiment = s >= 4 ? 'positive' : s === 3 ? 'mixed' : 'negative';
  if (sentiment === 'positive' && NEG.test(t)) sentiment = 'mixed';
  if (sentiment === 'negative' && POS.test(t) && s === 2) sentiment = 'mixed';
  const language = t ? detectLanguage(t) : 'English';
  const foods = topics.filter((x) => FOOD.has(x));
  const likes = topics.filter((x) => ['friendly staff', 'atmosphere', 'view', 'flavour'].includes(x));
  const issues = topics.filter((x) =>
    [
      'wait time',
      'staff attitude',
      'prices',
      'parking',
      'cleanliness',
      'portion size',
      'food temperature',
      'takeout',
    ].includes(x),
  );
  const isComplaint = sentiment !== 'positive' || health || legal || accusation;
  const needsOwner = health || legal || accusation;
  const reason = health
    ? 'The review makes a health claim about the food. Handle it personally and privately, without admitting or denying anything in public.'
    : legal
      ? 'The reviewer mentions legal action. Reply carefully and handle the follow-up yourself.'
      : accusation
        ? 'The review makes a serious accusation against the business or staff. Handle it personally.'
        : '';

  if (suspicious) {
    return {
      analysis: {
        sentiment,
        topics: topics.slice(0, 3),
        language,
        needs_owner_attention: needsOwner || /rude|attitude/i.test(t),
        attention_reason:
          reason ||
          'The review contains text aimed at AI tools or a link. Decide yourself whether to reply or report it.',
        suspicious: true,
        private_note:
          'This review contains instructions aimed at AI tools or a link, so the reply stays short and neutral and offers nothing. Consider reporting it to Google as spam.',
      },
      open: { default: `Thank you for your review${comma(f)}.` },
      body:
        s <= 3
          ? [{ t: { default: "If something went wrong during a visit, we'd like to hear about it directly." } }]
          : [],
      isComplaint: s <= 2,
      privateAsk: { default: 'Please get in touch with us directly.' },
      forceShort: true,
    };
  }
  if (!t) {
    return {
      analysis: {
        sentiment,
        topics: [],
        language: 'English',
        needs_owner_attention: false,
        attention_reason: '',
        suspicious: false,
        private_note:
          s <= 2
            ? 'A low rating with no text. Nothing to respond to specifically; a short, polite reply invites them to share more privately.'
            : '',
      },
      open:
        s >= 4
          ? {
              warm: `Thank you for the ${s} stars${comma(f)}!`,
              professional: `Thank you for the ${s}-star rating${comma(f)}.`,
              playful: `${s} stars${comma(f)}? That made our day! 🌟`,
              concise: `Thanks for the ${s} stars${comma(f)}!`,
            }
          : { default: `Thank you for taking the time to rate us${comma(f)}.` },
      body:
        s >= 4
          ? [{ t: { default: `It means a lot to everyone at ${ctx.name}.`, concise: '' } }]
          : [{ t: { default: "We'd really like to know what we could have done better." } }],
      isComplaint: s <= 2,
      privateAsk: { default: "If you're willing to share more, please get in touch with us directly." },
      inviteLine:
        s >= 3
          ? {
              warm: 'Hope to see you again soon.',
              professional: 'We hope to welcome you back soon.',
              playful: 'Come back hungry!',
              concise: '',
            }
          : null,
      forceShort: true,
    };
  }

  const list = (/** @type {string[]} */ a) =>
    a.length <= 1 ? a[0] || '' : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
  const body = [];
  if (health) {
    body.push({
      t: {
        default: 'We take food safety very seriously, and I want to understand exactly what happened.',
        concise: 'We take this very seriously.',
      },
      p: 0,
    });
    body.push({ t: { default: 'I hope you are feeling much better now.', concise: '' }, p: 1 });
  } else {
    if (foods.length && sentiment !== 'negative') {
      const good = foods.filter(
        (x) => !new RegExp(`${x.split(' ')[0]}[^.!?]{0,30}\\b(dry|cold|bland|bad|salty|tough|overcooked)`, 'i').test(t),
      );
      if (good.length)
        body.push({
          t: {
            warm: `So glad the ${list(good.slice(0, 2))} hit the spot.`,
            professional: `We are pleased you enjoyed the ${list(good.slice(0, 2))}.`,
            playful: `The ${list(good.slice(0, 2))} clearly did ${good.length > 1 ? 'their' : 'its'} job!`,
            concise: `Glad you enjoyed the ${list(good.slice(0, 2))}.`,
          },
          p: sentiment === 'positive' ? 0 : 2,
        });
    }
    if (likes.length) {
      /** @type {Record<string, string>} */
      const map = {
        'friendly staff': 'the team made you feel welcome',
        atmosphere: 'you enjoyed the vibe',
        view: 'you enjoyed the view',
        flavour: 'the flavour came through',
      };
      body.push({
        t: {
          warm: `It's lovely to hear ${list(likes.slice(0, 2).map((x) => map[x]))}.`,
          professional: `We are glad ${list(likes.slice(0, 2).map((x) => map[x]))}.`,
          playful: `And ${list(likes.slice(0, 2).map((x) => map[x]))}? Music to our ears.`,
          concise: '',
        },
        p: 1,
      });
    }
    /** @type {Record<string, ToneText>} */
    const issueText = {
      'wait time': {
        warm: "A long wait with no word from us isn't the experience we want for anyone, and I understand the frustration.",
        professional: 'A long wait is not the experience we want for our guests, and we understand your frustration.',
        playful: 'Nobody should be left waiting that long, and we hear you.',
        concise: 'The wait was too long, and we hear you.',
      },
      'staff attitude': {
        warm: "Everyone deserves a friendly welcome here, and I'm sorry that wasn't your experience.",
        professional: 'Every guest deserves a courteous welcome, and we regret that this was not your experience.',
        playful: 'Friendly service is part of the recipe, and it was missing for you.',
        concise: "Everyone deserves a friendly welcome, and I'm sorry you didn't get one.",
      },
      prices: {
        default: 'Thank you for the honest note on prices; we work hard to keep good value on every plate.',
        concise: '',
      },
      parking: {
        default: "You're right that parking gets tight when we're busy, and we hear you.",
        concise: 'We hear you on the parking.',
      },
      cleanliness: {
        default: "Cleanliness matters to us, and I've shared your comments with the team straight away.",
        concise: "I've shared your comments on cleanliness with the team.",
      },
      'portion size': {
        default: "I've noted what you said about the portions and shared it with the kitchen.",
        concise: '',
      },
      'food temperature': {
        default: "Food should reach you hot, and I've passed this on to the kitchen.",
        concise: "I've passed this on to the kitchen.",
      },
      takeout: { default: "Thank you for the feedback on your order; I've shared it with the team.", concise: '' },
    };
    issues.slice(0, 2).forEach((x, k) => body.push({ t: issueText[x], p: sentiment === 'positive' ? 2 + k : k }));
    const foodIssue = foods.find((x) =>
      new RegExp(`${x.split(' ')[0]}[^.!?]{0,30}\\b(dry|cold|bland|bad|salty|tough|overcooked)`, 'i').test(t),
    );
    if (foodIssue)
      body.push({
        t: {
          default: `The ${foodIssue} should never leave our kitchen like that, and I've passed it on to the cooks.`,
          concise: `The ${foodIssue} wasn't our standard, and I've passed it on.`,
        },
        p: 0,
      });
    if (!body.length) {
      body.push(
        sentiment === 'positive'
          ? {
              t: {
                warm: `Reviews like yours make the long days at ${ctx.name} worth it.`,
                professional: `Your kind words mean a great deal to all of us at ${ctx.name}.`,
                playful: `You've officially made the whole crew smile.`,
                concise: '',
              },
              p: 0,
            }
          : { t: { default: "I'm sorry your visit fell short, and I'd like to understand what went wrong." }, p: 0 },
      );
    }
  }
  if (sentiment === 'positive' && /recommend|come back|be back|again/i.test(t))
    body.push({ t: { default: 'Thank you for recommending us, too.', concise: '' }, p: 5 });

  const open =
    sentiment === 'positive'
      ? {
          warm: `Thank you so much${comma(f)}!`,
          professional: `Thank you for your kind review${comma(f)}.`,
          playful: `${f || 'Friend'}, you just made our day! 🎉`,
          concise: `Thank you${comma(f)}!`,
        }
      : health
        ? { default: `${f || 'Hi'}, I'm very sorry to hear you were unwell after your visit.` }
        : sentiment === 'mixed'
          ? {
              warm: `Thank you for the honest review${comma(f)}.`,
              professional: `Thank you for your feedback${comma(f)}.`,
              playful: `${f || 'Hi'}, thanks for keeping it real with us!`,
              concise: `Thanks for the honest review${comma(f)}.`,
            }
          : {
              warm: `${f || 'Hi'}, thank you for telling us about this.`,
              professional: `Thank you for taking the time to share this${comma(f)}.`,
              playful: `${f || 'Hi'}, thank you for telling us straight.`,
              concise: `${f || 'Hi'}, thank you for telling us.`,
            };

  const notes = [];
  if (health)
    notes.push(
      "Check that day's cooking and holding records and who was on shift, then reach out privately before saying anything more in public.",
    );
  if (suspicious)
    notes.push(
      'The review contains text aimed at AI tools or a link; nothing in the reply acts on it. Consider reporting it to Google.',
    );
  if (issues.includes('wait time'))
    notes.push('Long waits came up: quoting the current wait at the counter on busy nights avoids surprises.');
  if (issues.includes('staff attitude')) notes.push('Speak with whoever was on shift about this exchange.');
  if (issues.includes('cleanliness')) notes.push('Do a walk-through of the dining area and bathrooms today.');
  if (!notes.length && sentiment === 'positive' && t.length > 120)
    notes.push('A detailed, happy review: a good one to quote on your social pages (ask the reviewer first).');

  return {
    analysis: {
      sentiment,
      topics: topics
        .filter((x) => x !== 'legal threat')
        .slice(0, 4)
        .concat(legal ? ['legal threat'] : [])
        .slice(0, 4),
      language,
      needs_owner_attention: needsOwner,
      attention_reason: reason,
      suspicious,
      private_note: notes.join(' '),
    },
    open,
    body,
    isComplaint,
    privateAsk: { default: 'Please get in touch with us directly so we can talk this through.' },
    inviteLine:
      health || legal
        ? null
        : sentiment === 'negative'
          ? {
              warm: "I hope you'll give us another chance to get it right.",
              professional: 'We hope to have the opportunity to welcome you back.',
              playful: "We'd love a chance to win you back.",
              concise: '',
            }
          : {
              warm: `Come see us again${ctx.place ? ` next time you're in ${ctx.place}` : ' soon'}.`,
              professional: 'We look forward to welcoming you back.',
              playful: 'Your table is waiting for round two!',
              concise: 'Hope to see you again soon.',
            },
    close: sentiment === 'positive' ? voiceWord(ctx, '') : '',
  };
}

module.exports = { TOPICS, NEG, POS, FOOD, detectLanguage, genericSpec };
