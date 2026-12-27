// Hand-written sample-mode replies for the eight built-in reviews (reviews.json, ids r1 to r8).
// Each reply still follows the owner's settings read from the system prompt (ctx): names, phrases,
// tone and the sign-off and contact switches.
const { comma, voiceWord } = require('./text');

// ---------- The eight built-in reviews ----------
/**
 * @param {string} id
 * @param {ReplyContext} ctx
 * @returns {ReplySpec | null}
 */
function sampleSpec(id, ctx) {
  const f = ctx.first;
  const own = ctx.ownerFirst;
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

module.exports = { sampleSpec };
