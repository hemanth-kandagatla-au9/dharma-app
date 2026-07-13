// Standard scenario bank for the Dharma wizard's stress-test phase, grouped
// by category. The wizard surfaces the scenarios matching the dharma's
// chosen category, plus always requires one custom scenario on top.
export const CATEGORIES = ["health", "finance", "discipline", "relationship", "spiritual"];

export const SCENARIO_BANK = {
  health: [
    "You're sick with a fever. Does this dharma still apply?",
    "You're on vacation, away from your normal routine. Does it still apply?",
    "A doctor advises against it temporarily for a medical reason. Does it still apply?",
    "You're exhausted after a terrible night's sleep. Does it still apply?",
    "You're injured and physically cannot perform it as written. Does it still apply?",
  ],
  finance: [
    "An unexpected emergency expense comes up that would require breaking this dharma to cover it. Does it still apply?",
    "A friend asks to borrow money in a way that conflicts with this dharma. Does it still apply?",
    "You get a bonus and are tempted to make an exception just this once. Does it still apply?",
    "You're traveling and local prices make this dharma hard to keep exactly. Does it still apply?",
    "A once-in-a-lifetime opportunity requires bending this rule slightly. Does it still apply?",
  ],
  discipline: [
    "You're extremely busy with a work deadline. Does this dharma still apply?",
    "Nobody would ever find out if you skipped it today. Does it still apply?",
    "You already broke it once this week — does a second lapse matter as much?",
    "A guest or houseguest makes it socially awkward to keep. Does it still apply?",
    "You're on a streak and afraid breaking it once will make you give up entirely. Does it still apply?",
  ],
  relationship: [
    "Your partner explicitly asks you to make an exception, just this once. Does it still apply?",
    "Keeping this dharma would mean disappointing a family member at an event. Does it still apply?",
    "You're in a disagreement with your partner and keeping this feels like 'winning.' Does it still apply?",
    "A close friend is going through a crisis and needs you in a way that conflicts with this dharma. Does it still apply?",
    "Keeping this dharma publicly embarrasses someone you love. Does it still apply?",
  ],
  spiritual: [
    "You're on a retreat or pilgrimage with different norms. Does this dharma still apply?",
    "A teacher or elder you respect suggests a different approach. Does it still apply?",
    "You're in a season of doubt about why you hold this at all. Does it still apply?",
    "A festival or holy day creates a tempting exception. Does it still apply?",
    "You feel spiritually 'full' already and tempted to skip it just today. Does it still apply?",
  ],
};

// Generic stress-tests used when the dharma has a custom (user-created)
// category that has no dedicated scenario set.
export const GENERIC_SCENARIOS = [
  "You're sick, exhausted, or otherwise not at your best. Does this dharma still apply?",
  "You're traveling or outside your normal routine. Does it still apply?",
  "Nobody would ever find out if you skipped it this once. Does it still apply?",
  "Someone you care about asks you to make an exception, just this once. Does it still apply?",
  "You already lapsed once recently — does keeping it still matter today?",
];

export function getScenariosForCategory(category) {
  return SCENARIO_BANK[category] || GENERIC_SCENARIOS;
}
