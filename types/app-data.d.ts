// The review reply assistant's records (server.js). Global names for the JSDoc comments; only used
// by the type check (npm run typecheck).

/** The business the replies speak for (business.json, edited on the Brand voice screen). */
interface Business {
  name: string;
  type: string;
  location: string;
  owner: string;
  signoff: string;
  phone: string;
  email: string;
  hours: string;
  voice: string;
  highlights: string[];
  policies: string[];
  never_say: string[];
}

/** A review: one of the built-in samples (reviews.json) or one a visitor pasted in. */
interface Review {
  id: string;
  author: string;
  stars: number;
  date: string;
  source: string;
  text: string;
  /** Set on the built-in samples. */
  sample?: boolean;
}

/** One wording check on a reply (checks() in server.js). */
interface ReplyCheck {
  level: 'ok' | 'warn' | 'bad';
  text: string;
}

/** The choices the owner makes for a reply (readOptions() in server.js). */
interface ReplyOptions {
  tone: string;
  length: string;
  invite: boolean;
  signoff: boolean;
  contact: boolean;
}

/** What Claude sends back through the review_reply tool. */
interface ReplyToolResult {
  sentiment: string;
  topics: string[];
  language: string;
  needs_owner_attention: boolean;
  attention_reason: string;
  suspicious: boolean;
  reply: string;
  short_reply: string;
  private_note: string;
}

/** A drafted reply, saved by review id. */
interface DraftReply {
  reviewId: string;
  sentiment: 'positive' | 'mixed' | 'negative';
  topics: string[];
  language: string;
  needsOwner: boolean;
  attentionReason: string;
  suspicious: boolean;
  reply: string;
  shortReply: string;
  privateNote: string;
  checks: ReplyCheck[];
  options: ReplyOptions;
  status: 'draft' | 'posted';
  createdAt: string;
  editedAt?: string;
  model: string;
}

/** A review as the page gets it, with its reply if there is one. */
type ReviewWithReply = Review & { reply: DraftReply | null };

/** Everything the review reply assistant saves. */
interface ReviewsData {
  business: Business;
  reviews: Review[];
  replies: Record<string, DraftReply>;
}

// ---------- Sample mode (demo.js and sample-mode/) ----------

/** The owner's settings that sample mode reads back from the system prompt (readSystem() in demo.js). */
interface ReplyContext {
  name: string;
  type: string;
  place: string;
  owner: string;
  ownerFirst: string;
  phone: string;
  email: string;
  voice: string;
  /** Quoted phrases from the brand voice, e.g. "Bless up". */
  phrases: string[];
  highlights: string[];
  policies: string;
  never: string[];
  tone: string;
  length: string;
  invite: boolean;
  signoff: string;
  contact: boolean;
  /** The reviewer's first name, or "" (set once the review is read). */
  first?: string;
}

/** Reply wording: the same for every tone, or one wording per tone (with a default for the rest). */
type ToneText = string | { warm?: string; professional?: string; playful?: string; concise?: string; default?: string };

/** One sentence of a reply body. Lower `p` (priority) is kept first when the reply must be short. */
interface ReplySentence {
  t: ToneText;
  p?: number;
}

/** A sample reply plan: the analysis plus the parts compose() in demo.js puts together. */
interface ReplySpec {
  analysis: {
    sentiment: string;
    topics: string[];
    language: string;
    needs_owner_attention?: boolean;
    attention_reason?: string;
    suspicious?: boolean;
    private_note?: string;
  };
  open: ToneText;
  body?: ReplySentence[];
  close?: ToneText;
  isComplaint?: boolean;
  contactLine?: ToneText;
  privateAsk?: ToneText;
  inviteLine?: ToneText | null;
  /** Always use the short length, whatever the owner picked. */
  forceShort?: boolean;
}
