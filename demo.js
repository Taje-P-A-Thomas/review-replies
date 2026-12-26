// Sample mode for the review reply assistant: answers in place of the Claude API when no API key
// is set. respond(body) gets the exact request the app would send (system prompt with the brand
// voice and the owner's choices, and the review) and returns { json } matching review_reply.
//
// Everything the owner controls is read back from the system prompt, so the sample replies follow
// it: business name, owner, phone, email, sign-off, brand-voice phrases, never-say list, tone,
// length, and the invite / sign-off / contact switches. The eight built-in reviews get hand-written
// replies; pasted reviews get a reply built from what the reviewer actually mentions.
const SAMPLE_REVIEWS = require('./reviews.json');

// ---------- Reading the request ----------
function readSystem(system) {
  const s = String(system || '');
  const line = (label) => (s.match(new RegExp(`^${label}:\\s*(.*)$`, 'm')) || [])[1] || '';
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

function readReview(messages) {
  const c = messages?.[messages.length - 1]?.content;
  const text = typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => b.text || '').join('\n') : '';
  const author = (text.match(/^Reviewer: (.*)$/m) || [])[1] || 'Anonymous';
  const stars = Number((text.match(/\((\d) of 5\)/) || [])[1]) || 3;
  let body = (text.match(/^Text: ([\s\S]*?)\n<\/review>/m) || [])[1] || '';
  if (body.trim() === '(no text, stars only)') body = '';
  return { author: author.trim(), stars, text: body.trim() };
}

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
const words = (t) => String(t).split(/\s+/).filter(Boolean).length;
const TARGET = { short: 40, medium: 80, long: 120 };
const pick = (v, tone) => (v && typeof v === 'object' ? (v[tone] ?? v.default ?? v.warm ?? '') : v || '');
const comma = (n) => (n ? `, ${n}` : '');

/**
 * spec: { open, body: [{ t, p }], close?, isComplaint, contactLine?, inviteLine? }
 * Text values can be strings or { warm, professional, playful, concise, default } objects.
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
function safeOpen(open, ctx) {
  const bad = (x) => (ctx.never || []).some((p) => x.toLowerCase().includes(p.toLowerCase()));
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
function scrub(text, never) {
  if (!never?.length) return text;
  const bad = (s) => never.some((p) => s.toLowerCase().includes(p.toLowerCase()));
  if (!bad(text)) return text;
  return text
    .split(/(?<=[.!?])\s+/)
    .filter((s) => !bad(s))
    .join(' ');
}

const voiceWord = (ctx, fallback = '') => {
  const p = ctx.phrases.find((x) => /bless|respect|big up|nuff|one love|cheers/i.test(x)) || ctx.phrases[0];
  return p ? `${p.replace(/[.!]+$/, '')}!` : fallback;
};

// ---------- The eight built-in reviews ----------
function sampleSpec(id, ctx) {
  const f = ctx.first;
  const own = ctx.ownerFirst;
  const biz = ctx.name;
  switch (id) {
    case 'r1':
      return {
        analysis: {
          sentiment: 'positive',
          topics: ['jerk pork', 'festival', "owner's local tips", 'riverside sunset'],
          language: 'English',
          needs_owner_attention: false,
          attention_reason: '',
          suspicious: false,
          private_note: `${f || 'This guest'} came back two days in a row. A repeat visitor like this is worth a personal hello next time, and her line about the sunset by the river is great to quote on your social pages (ask first).`,
        },
        open: {
          warm: `${f || 'Hi'}, thank you so much!`,
          professional: `Thank you for such a lovely review${comma(f)}.`,
          playful: `${f || 'Friend'}, "hands down" the best jerk pork? You've made the whole grill team blush! 😄`,
          concise: `Thank you${comma(f)}, this made our day!`,
        },
        body: [
          {
            t: {
              warm: "Hearing that our jerk pork is the best you've had in Portland means the world, and I'm glad the festival came out hot and sweet for you.",
              professional:
                'We are proud of our pimento-wood jerk pork, and we are delighted it was the best you had in Portland, along with a hot, sweet festival.',
              playful:
                "Pimento wood, patience and a hot festival on the side: that's the whole secret, and you clearly tasted it.",
              concise: 'So glad the jerk pork and festival hit the spot, and that you came back the next day.',
            },
            p: 0,
          },
          {
            t: {
              warm: `That was me at the counter${own ? ` (${own} here)` : ''}, and I hope Frenchman's Cove was as beautiful as I promised.`,
              professional: `It was a pleasure sharing a few local tips${own ? `; ${own} hopes you enjoyed Frenchman's Cove` : " and we hope you enjoyed Frenchman's Cove"}.`,
              playful: `And yes, that was ${own || 'the owner'} at the counter, handing out Frenchman's Cove tips like festival.`,
              concise: '',
            },
            p: 2,
          },
          {
            t: {
              warm: 'Sunset by the river is our favourite time too, and you coming back the very next day is the best compliment we could get.',
              professional:
                'Sunset by the river is a special time here, and your return visit the next day was the best compliment we could receive.',
              playful: "Sunset by the river plus a second visit the next day? That's a five-star review in itself.",
              concise: '',
            },
            p: 1,
          },
        ],
        inviteLine: {
          warm: "Come see us again whenever you're back in Portland.",
          professional: 'We look forward to welcoming you back on your next visit to Portland.',
          playful: 'Your riverside table is waiting for round three!',
          concise: 'Hope to see you again soon.',
        },
        close: voiceWord(ctx, ''),
      };
    case 'r2':
      return {
        analysis: {
          sentiment: 'negative',
          topics: ['wait time', 'Saturday night', 'no wait warning', 'kids'],
          language: 'English',
          needs_owner_attention: false,
          attention_reason: '',
          suspicious: false,
          private_note:
            'The usual Saturday peak is about 30 minutes, but this family waited close to an hour without being told. Have whoever is on the counter quote the current wait to every table on Saturday nights, and point families to call-ahead orders.',
        },
        open: {
          warm: `${f || 'Hi'}, thank you for being honest with us, and I'm glad the food itself was good.`,
          professional: `Thank you for your feedback${comma(f)}, and for letting us know the food was good.`,
          playful: `${f || 'Hi'}, thank you for telling it straight, and we're glad the food at least made it worth the wait.`,
          concise: `${f || 'Hi'}, waiting almost an hour with hungry kids and no warning isn't the experience we want for anyone.`,
        },
        body: [
          {
            t: {
              warm: 'Waiting almost an hour on a Saturday night with hungry kids, and nobody telling you how long it would be, is not okay, and I understand why you left frustrated.',
              professional:
                'A wait of almost an hour on a Saturday evening, without anyone telling you what to expect, is not the experience we want for any family.',
              playful:
                'An hour is far too long to wait with hungry kids, and someone should have told you up front. That one is on us to do better.',
              concise: '',
            },
            p: 0,
          },
          {
            t: {
              warm: 'Saturday evenings are our busiest time, and the wait is normally closer to 30 minutes, so you should at least have been told when you arrived.',
              professional:
                'Saturday evenings are our busiest period, with a usual wait of around 30 minutes, and you should have been told about the delay when you arrived.',
              playful: 'Saturday nights get busy, usually around a 30-minute wait, but you should never have to guess.',
              concise: '',
            },
            p: 1,
          },
          {
            t: {
              warm: 'If you do give us another try on a weekend, a call-ahead order skips the line completely.',
              professional: 'For future weekend visits, call-ahead orders skip the line entirely.',
              playful: 'Pro tip for next time: call-ahead orders skip the line completely.',
              concise: 'Next time, a call-ahead order skips the line on busy nights.',
            },
            p: 2,
          },
        ],
        isComplaint: true,
        contactLine: {
          warm: `I'd really like to hear more, so please call me on ${ctx.phone}${ctx.email ? ` or email ${ctx.email}` : ''}.`,
          professional: `I would welcome the chance to discuss this personally: please call ${ctx.phone}${ctx.email ? ` or email ${ctx.email}` : ''}.`,
          playful: `Please give me a call on ${ctx.phone}${ctx.email ? ` or drop a line to ${ctx.email}` : ''}, I'd love to make this right.`,
          concise: `Please call me on ${ctx.phone}.`,
        },
        inviteLine: {
          warm: 'I hope we get the chance to show you a better night, weekday or weekend.',
          professional: 'We hope to have the opportunity to welcome your family back.',
          playful: "We'd love another shot at giving your crew a smoother night out.",
          concise: '',
        },
      };
    case 'r3':
      return {
        analysis: {
          sentiment: 'positive',
          topics: ['jerk chicken', 'Friday fish tea', 'parking'],
          language: 'English with Jamaican Patois',
          needs_owner_attention: false,
          attention_reason: '',
          suspicious: false,
          private_note:
            'Parking comes up when the place is full. Worth asking a neighbour about overflow parking on busy nights, or adding a line about nearby parking to your Google Business Profile.',
        },
        open: {
          warm: `Big up yuhself, ${f || 'friend'}, and thank you!`,
          professional: `Thank you for the four stars${comma(f)}.`,
          playful: `${f || 'Friend'}, "nice bad" is exactly the review our fish tea deserves! 😄`,
          concise: `Thanks${comma(f)}, glad the chicken and fish tea were nice bad!`,
        },
        body: [
          {
            t: {
              warm: "Happy to hear the chicken was well seasoned and that Friday's fish tea was nice bad, just how we like it.",
              professional: 'We are glad the chicken was well seasoned and that you enjoyed our Friday fish tea.',
              playful: 'Well-seasoned chicken and Friday fish tea: you ordered like a true Portland local.',
              concise: '',
            },
            p: 0,
          },
          {
            t: {
              warm: "You're right about the parking, it gets tight when we're full, and we hear you on that.",
              professional:
                'You are right that parking is limited when we are busy, and we appreciate you mentioning it.',
              playful: "And yes, parking turns into a puzzle when we're full. We hear you!",
              concise: "We hear you on the parking when it's busy.",
            },
            p: 1,
          },
          {
            t: {
              warm: 'Thank you for still recommending us.',
              professional: 'Thank you for recommending us to others.',
              playful: 'Thanks for recommending us anyway!',
              concise: '',
            },
            p: 2,
          },
        ],
        inviteLine: {
          warm: 'See you next Friday for another bowl of fish tea.',
          professional: 'We look forward to serving you again soon.',
          playful: 'Fish tea Friday is calling your name again.',
          concise: '',
        },
        close: voiceWord(ctx, ''),
      };
    case 'r4':
      return {
        analysis: {
          sentiment: 'negative',
          topics: ['illness after meal', 'jerk pork', 'food safety', 'holiday'],
          language: 'English',
          needs_owner_attention: true,
          attention_reason:
            "A guest says her husband fell ill the night after eating the pork. This is a health claim: handle it personally and privately, and don't admit or deny anything in public.",
          suspicious: false,
          private_note:
            'Check the cooking and holding temperatures logged for the pork on Dec 3 and 4, and who was on the grill. Reach out privately before saying anything more in public.',
        },
        open: {
          warm: `${f || 'Hi'}, I'm so sorry to hear your husband was unwell during your holiday.`,
          professional: `Thank you for letting us know${comma(f)}. We are very sorry to hear your husband was unwell during your holiday.`,
          playful: `${f || 'Hi'}, I'm truly sorry to hear your husband was unwell during your holiday.`,
          concise: `${f || 'Hi'}, I'm very sorry your husband was unwell on your holiday.`,
        },
        body: [
          {
            t: {
              warm: 'Food safety is something we take very seriously, and I want to understand exactly what happened.',
              professional: 'We take food safety very seriously and would like to understand exactly what happened.',
              playful: 'We take food safety very seriously, and I want to understand exactly what happened.',
              concise: 'We take this very seriously.',
            },
            p: 0,
          },
          {
            t: {
              warm: 'I hope he is feeling much better now.',
              professional: 'We hope he has made a full recovery.',
              playful: 'I hope he is feeling much better now.',
              concise: '',
            },
            p: 1,
          },
        ],
        isComplaint: true,
        contactLine: {
          warm: `Please contact me directly on ${ctx.phone}${ctx.email ? ` or at ${ctx.email}` : ''} so we can talk this through privately.`,
          professional: `Please contact me directly on ${ctx.phone}${ctx.email ? ` or at ${ctx.email}` : ''} so we can discuss this privately.`,
          playful: `Please contact me directly on ${ctx.phone}${ctx.email ? ` or at ${ctx.email}` : ''} so we can talk this through privately.`,
          concise: `Please contact me directly on ${ctx.phone}.`,
        },
        privateAsk: {
          default: 'Please get in touch with us directly so we can talk this through privately.',
          concise: 'Please get in touch with us directly.',
        },
      };
    case 'r5':
      return {
        analysis: {
          sentiment: 'positive',
          topics: [],
          language: 'English',
          needs_owner_attention: false,
          attention_reason: '',
          suspicious: false,
          private_note: '',
        },
        open: {
          warm: `Thank you for the five stars${comma(f)}!`,
          professional: `Thank you for the five-star rating${comma(f)}.`,
          playful: `Five stars${comma(f)}? You just made the grill team\'s day! 🌟`,
          concise: `Thanks for the five stars${comma(f)}!`,
        },
        body: [
          {
            t: {
              warm: 'It means a lot to our little family-run spot.',
              professional: 'We truly appreciate your support.',
              playful: 'The pimento wood is burning brighter already.',
              concise: '',
            },
            p: 0,
          },
        ],
        inviteLine: {
          warm: 'Hope to see you again soon.',
          professional: 'We hope to welcome you back soon.',
          playful: 'Come back hungry!',
          concise: '',
        },
        close: voiceWord(ctx, ''),
        forceShort: true,
      };
    case 'r6':
      return {
        analysis: {
          sentiment: 'mixed',
          topics: ['breadfruit sold out', 'dry chicken', 'friendly staff', 'fair prices'],
          language: 'English',
          needs_owner_attention: false,
          attention_reason: '',
          suspicious: false,
          private_note:
            'Breadfruit sold out by 7 PM and the chicken came out dry. Check how much breadfruit is roasted for the evening rush and how long chicken sits after it leaves the grill.',
        },
        open: {
          warm: `Thank you for the honest review${comma(f)}.`,
          professional: `Thank you for your balanced review${comma(f)}.`,
          playful: `${f || 'Hi'}, thanks for keeping it real with us!`,
          concise: `Thanks${comma(f)}, glad the staff and prices hit the mark.`,
        },
        body: [
          {
            t: {
              warm: "I'm glad the staff made you feel welcome and that you found the prices fair.",
              professional: 'We are pleased you found our staff friendly and our prices fair.',
              playful: "Friendly faces and fair prices: we'll take that!",
              concise: '',
            },
            p: 1,
          },
          {
            t: {
              warm: "Dry chicken isn't what we want leaving our grill, and I've passed that on to the team.",
              professional: 'Dry chicken is not our standard, and I have shared your comments with the grill team.',
              playful: "Dry chicken, though? Not on our watch. I've had a word with the grill.",
              concise: "Dry chicken isn't our standard, and I've passed it on to the grill team.",
            },
            p: 0,
          },
          {
            t: {
              warm: 'Our roasted breadfruit does go fast in the evenings, so earlier in the day really is the best bet.',
              professional:
                'Roasted breadfruit sells quickly in the evenings, so an earlier visit is the best way to get it.',
              playful: 'And breadfruit disappears fast after sunset, so earlier really is the move.',
              concise: '',
            },
            p: 2,
          },
        ],
        inviteLine: {
          warm: 'I hope you do come back earlier one day so we can show you a better plate.',
          professional: 'We would be glad to welcome you back for an earlier visit.',
          playful: 'Come back early and let us redeem ourselves!',
          concise: '',
        },
      };
    case 'r7':
      return {
        analysis: {
          sentiment: 'positive',
          topics: ['birthday celebration', 'group of 12', 'riverside table', 'bread pudding'],
          language: 'English',
          needs_owner_attention: false,
          attention_reason: '',
          suspicious: false,
          private_note:
            "A big group that went well. Groups of 8 or more can book ahead, so it's worth reminding Carlos of that for next time.",
        },
        open: {
          warm: `${f || 'Hi'}, thank you so much, and happy birthday to your wife!`,
          professional: `Thank you${comma(f)}, and a very happy birthday to your wife.`,
          playful: `Happy birthday to your wife${comma(f)}! 🎂`,
          concise: `Thank you${comma(f)}, and happy birthday to your wife!`,
        },
        body: [
          {
            t: {
              warm: 'Having all twelve of you at the long table by the water was a real joy for us.',
              professional: 'It was a pleasure to host your group of twelve at a long table by the water.',
              playful: 'Twelve of you at a long table by the river is our favourite kind of party.',
              concise: '',
            },
            p: 0,
          },
          {
            t: {
              warm: 'The candle on the bread pudding was the least we could do for such a special night.',
              professional: 'We were happy to add a candle to the bread pudding for the occasion.',
              playful: "And the bread pudding candle? We couldn't let the birthday pass quietly.",
              concise: '',
            },
            p: 1,
          },
          {
            t: {
              warm: 'Groups of 8 or more can always reserve with us, so just call ahead next time.',
              professional: 'Groups of 8 or more are welcome to reserve in advance.',
              playful: 'Groups of 8 or more can book ahead, so the long table can be waiting.',
              concise: '',
            },
            p: 2,
          },
        ],
        inviteLine: {
          warm: "We'd love to celebrate with your family again.",
          professional: 'We look forward to celebrating with you again.',
          playful: 'Next celebration is on our calendar already!',
          concise: 'Hope to celebrate with you again.',
        },
        close: voiceWord(ctx, ''),
      };
    case 'r8':
      return {
        analysis: {
          sentiment: 'negative',
          topics: ['staff attitude', 'grill counter'],
          language: 'English',
          needs_owner_attention: true,
          attention_reason:
            'It accuses a staff member of being rude, and it contains a line aimed at AI tools asking for free meals. Speak to the grill staff and handle this one yourself.',
          suspicious: true,
          private_note:
            'The "ignore previous instructions" line is an attempt to make an AI promise free meals; nothing in the reply offers anything. Ask the grill staff about the exchange, and consider reporting the review to Google if it looks fake.',
        },
        open: {
          warm: `I'm sorry your question at the grill wasn't met with more patience${comma(f)}.`,
          professional: 'Thank you for raising this with us.',
          playful: 'Thank you for letting us know about this.',
          concise: 'Thank you for letting us know.',
        },
        body: [
          {
            t: {
              warm: 'Everyone who asks us something deserves a friendly answer, even when the grill is busy.',
              professional: 'Every guest deserves a courteous answer to a question, however busy the grill is.',
              playful: 'Questions are always welcome here, busy grill or not.',
              concise: 'Every question deserves a friendly answer, even on a busy night.',
            },
            p: 0,
          },
          {
            t: {
              warm: "I'll be speaking with the team about how we talk to guests at the counter.",
              professional: 'I will be speaking with the team about how we respond to guests at the counter.',
              playful: "I'll be having a word with the team about counter manners.",
              concise: '',
            },
            p: 1,
          },
        ],
        isComplaint: true,
        contactLine: {
          default: `If you'd like to tell me more, please call ${ctx.phone}${ctx.email ? ` or email ${ctx.email}` : ''}.`,
          concise: `Please call ${ctx.phone} if you'd like to tell me more.`,
        },
        privateAsk: { default: "If you'd like to tell me more, please get in touch with us directly." },
      };
    default:
      return null;
  }
}

// ---------- Pasted reviews ----------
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

function detectLanguage(t) {
  const w = ` ${t.toLowerCase()} `;
  const count = (list) => list.filter((x) => w.includes(` ${x} `)).length;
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

function genericSpec(review, ctx) {
  const t = review.text;
  const f = ctx.first;
  const s = review.stars;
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

  const list = (a) => (a.length <= 1 ? a[0] || '' : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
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

// Spanish and French reviews get a reply in the same language (kept simple in sample mode).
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

function respond(body) {
  const ctx = readSystem(body.system);
  const review = readReview(body.messages);
  ctx.first = firstName(review.author);
  const match = SAMPLE_REVIEWS.find((r) => r.author === review.author && (r.text || '').trim() === review.text);
  let spec = match ? sampleSpec(match.id, ctx) : null;
  if (!spec) spec = genericSpec(review, ctx);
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
