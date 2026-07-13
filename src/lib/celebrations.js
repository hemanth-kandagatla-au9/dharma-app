// Mala-completion celebration decrees. When a vow's 108th consecutive bead
// fills, one of these is revealed as a surprise. The pick is deterministic
// per (dharma, mala number) so both partners' devices reveal the SAME decree
// — no rerolling your way out of a pilgrimage.
//
// A household app for two adults; the "together" category is intentionally
// intimate but kept tasteful.

export const CELEBRATIONS = [
  // -- spiritual --
  { category: "Pilgrimage", text: "Plan a darshan you've long postponed — Tirupati Balaji, or the temple that matters most to you both. Book the travel this week; go together, and offer thanks for the discipline this vow built." },
  { category: "Pilgrimage", text: "Attend a sunrise aarti together at the nearest temple. No phones. Afterwards, breakfast somewhere you've never eaten." },
  { category: "Offering", text: "In honour of 108 kept days: feed someone who needs it — sponsor a temple annadanam or a meal drive, together, in both your names." },

  // -- experience --
  { category: "Experience", text: "That restaurant you keep saying you'll try 'sometime'? Sometime is tonight. Dress up like it's an anniversary." },
  { category: "Experience", text: "A one-day trip somewhere neither of you has ever been — pick it together tonight, go within the fortnight." },
  { category: "Experience", text: "Recreate your first date, detail by detail — same kind of place, same order of events, and tell each other what you actually thought back then." },
  { category: "Experience", text: "A full lazy morning in bed together — breakfast brought in, nowhere to be, phones in another room until noon." },

  // -- indulgence --
  { category: "Indulgence", text: "The one who completed the mala plans the entire weekend — and the other partner has no veto. None." },
  { category: "Indulgence", text: "A gift you'd never buy for yourself — chosen and given by your partner, budget agreed in advance, no practicality allowed." },
  { category: "Indulgence", text: "Couples massage or spa day — booked today, taken within the week. Discipline earned this softness." },

  // -- together (couple intimacy — tasteful, adult, consensual) --
  { category: "Together", text: "An entire evening devoted to your partner's pleasure — they lead, you follow, and their wishes are the only agenda." },
  { category: "Together", text: "A challenge celebration, in the spirit of 108: find your way to each other more than once in a single day. Pace yourselves." },
  { category: "Together", text: "A slow massage by candlelight — the kind that doesn't have to stay a massage." },
  { category: "Together", text: "Each of you speaks one wish out loud that you've never quite said — and tonight, one of them is honoured." },
  { category: "Together", text: "A private date night at home: cook together, dim the lights, and let the completer of this mala be thoroughly celebrated by their partner." },
];

// Deterministic pick: same dharma + same mala number → same decree everywhere.
export function pickCelebration(dharmaId, malaNumber) {
  const seed = `${dharmaId}:${malaNumber}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return CELEBRATIONS[Math.abs(hash) % CELEBRATIONS.length];
}
