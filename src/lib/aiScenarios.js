// AI-generated scenario stress-tests for the Dharma wizard.
//
// Uses Google Gemini's free tier (get a key at https://aistudio.google.com/apikey,
// no card required) via VITE_GEMINI_API_KEY. When no key is configured — or the
// call fails — the wizard falls back to the static bank in scenarioBank.js, so
// this is purely additive.
//
// Note: like all VITE_ vars, the key is embedded in the client bundle. Fine for
// a personal/household app with a free-tier key; if this app is ever deployed
// publicly, move this call behind a Supabase Edge Function instead.

const GEMINI_MODEL = "gemini-flash-latest";

export function isAiConfigured() {
  return Boolean(import.meta.env.VITE_GEMINI_API_KEY);
}

// Returns { interpretation, scenarios }. Throws a user-readable error if the
// vow statement is gibberish/too vague for the model to genuinely understand —
// it must prove comprehension before generating, never invent a meaning.
export async function generateAiScenarios({ title, category, description, violation }) {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) throw new Error("No AI key configured (VITE_GEMINI_API_KEY).");

  const prompt = `You are helping someone stress-test a personal vow (a "dharma") before they commit to it for life.

The vow statement: "${title}"
Category: ${category}
${description ? `Why they hold it: ${description}` : ""}
${violation ? `What they say counts as a violation: ${violation}` : ""}

STEP 1 — Comprehension check. Decide whether the vow statement is a clear, meaningful behavioral commitment that you genuinely understand. Be strict:
- If it is gibberish, random characters, placeholder text, a fragment, or so vague that you cannot say precisely WHAT behavior is being committed to, you do NOT understand it. Never guess or invent a plausible meaning — a wrong stress-test is worse than none.
- If it is understandable, restate the commitment in ONE plain sentence ("You are committing to ...") that a stranger would agree matches the original wording.

STEP 2 — Only if understood, generate exactly 8 short, realistic scenarios that pressure THIS specific vow. Rules:
- Every scenario must connect directly to the vow's own wording — reference its specific behaviors, amounts, times, or people. If the vow says "no purchases over 5000 without a 24h wait", scenarios must involve purchases, amounts, and timing — not generic willpower situations.
- Second person ("you"), one or two sentences each, each posing a real dilemma about whether the vow still applies.
- Cover a spread: an emergency, social pressure, a technical loophole in the exact wording, a strong emotional state, and edge cases the wording doesn't obviously cover.
- No duplicates, no trivially easy cases.

Return ONLY a JSON object, no markdown:
- Not understood: {"understood": false, "issue": "<one short sentence telling the writer exactly what is unclear or meaningless about their statement>"}
- Understood: {"understood": true, "interpretation": "<your one-sentence restatement>", "scenarios": ["<s1>", ..., "<s8>"]}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: "POST",
      // header auth (not ?key= query param) — required for the newer AQ.-format keys
      headers: { "Content-Type": "application/json", "X-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.9,
        },
      }),
    }
  );

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`AI scenario generation failed (${res.status}): ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("AI returned an empty response.");

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    // occasionally models wrap JSON in fences despite instructions
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("AI response was not valid JSON.");
    parsed = JSON.parse(match[0]);
  }

  if (parsed.understood === false) {
    throw new Error(
      `The AI couldn't make sense of this vow: ${parsed.issue || "the statement is unclear."} ` +
      "Go back to the Intent step and rewrite it as a specific, concrete commitment."
    );
  }

  const scenarios = (parsed.scenarios || [])
    .filter((s) => typeof s === "string" && s.trim().length > 10)
    .map((s) => s.trim())
    .slice(0, 10);
  if (scenarios.length < 4) throw new Error("AI returned too few usable scenarios — try regenerating.");

  return { interpretation: parsed.interpretation || "", scenarios };
}
