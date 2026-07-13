import React from "react";
import { Modal } from "../components/ui.jsx";

// In-app user manual, written for someone who has never seen the app.
// One running example ("No sweets after dinner") threads through everything.
export default function UserManual({ onClose }) {
  return (
    <Modal
      title="How Dharma Charter works"
      onClose={onClose}
      accent="var(--turmeric)"
      wide
      subtitle={
        <p style={{ fontSize: 13, color: "var(--ink-soft)", fontStyle: "italic", margin: 0 }}>
          A plain-language guide. Three minutes to read, one example throughout.
        </p>
      }
    >
        <Section title="1 · What is this app?" open>
          <P>Most habit apps let you edit or delete a goal the moment it gets hard. This app does the opposite, on purpose.</P>
          <P>Here you write a <B>Dharma</B> — a vow. A short, exact sentence about how you act. For example:</P>
          <Callout><B>"I do not eat sweets after dinner."</B></Callout>
          <P>Once a vow is active, <B>it can never be edited or deleted</B>. Like something carved in stone. If it turns out to be wrong, you don't quietly change it — you formally <I>amend</I> it (a new version is created and the old one stays on record) or <I>retire</I> it (with a written reason that also stays on record). Your history with a vow is permanent. That permanence is what makes keeping it mean something.</P>
          <P>There are two kinds of vows:</P>
          <UL items={[
            "Personal (\"Mine\") — only about you. Starts working the moment you create it. Nobody approves it.",
            "Shared (\"Ours\") — a rule for the whole household, like \"We don't discuss money after 10 pm.\" Your partner gets to challenge it, object to it, and vote on it before it becomes binding. That takes a few days — deliberately.",
          ]} />
        </Section>

        <Section title="2 · The beads — and why 108" open>
          <P>Every active vow shows a string of beads on its card. Here's exactly what that is:</P>
          <P>In Indian tradition, a <B>mala</B> is a prayer necklace with <B>108 beads</B>. When someone repeats a mantra, they move one bead per repetition; going all the way around — all 108 — completes one mala. The number itself is simply the traditional count, sacred in Hindu and Buddhist practice for centuries.</P>
          <P>This app borrows that ritual for your vows:</P>
          <UL items={[
            "Each day you keep the vow = one bead fills. (For weekly vows, each successful week fills a bead.)",
            "Keep it 108 days in a row = one full mala completed. That's roughly 3.5 months of unbroken practice — a genuine achievement, and the card celebrates it. Then a fresh mala begins.",
            "Break the vow = the current mala restarts from bead one. The days you kept aren't erased from history — the journal remembers — but the necklace starts over.",
          ]} />
          <P>So when your card says <I>"bead 3 of 108"</I>, it means: you've kept this vow 3 days straight, and you're 3 beads into your first mala. <B>Nothing happens at 108 — nothing is due, nothing expires.</B> It's not a deadline; it's a milestone, like a 100-day streak badge, wearing traditional clothes.</P>
          <P>The card shows only the last ~14 beads (a full 108 wouldn't fit on a phone); the caption underneath tracks the true count.</P>
        </Section>

        <Section title="3 · Your first vow, in five minutes">
          <P>Tap <B>"Inscribe a new Dharma"</B> on the Dharma tab. A step-by-step wizard opens. It will feel strict — that's the point; vague promises are why resolutions fail. Using our example:</P>
          <Step n="Category">Pick what area of life this touches. "No sweets after dinner" → <B>health</B>. (Or create your own category, like "parenting".)</Step>
          <Step n="Intent">Write the vow as a fact, not a wish. <I>"I'll try to eat less sugar"</I> gets rejected — words like "try", "should", "maybe" are blocked. <I>"I do not eat sweets after dinner"</I> passes.</Step>
          <Step n="Measurability">How would a referee score you? Ours is <B>Boolean</B> — each day you either did or didn't. Other options: a number cap (<I>"no more than ₹5,000"</I>), a weekly count (<I>"gym 3× a week"</I>), or a clock time (<I>"in bed by 11 pm"</I>).</Step>
          <Step n="Violation">Define breaking it, precisely, so future-you can't lawyer out: <I>"Eating any dessert, chocolate, or sugary snack after my evening meal ends. A biscuit with late tea counts."</I></Step>
          <Step n="Stress-test">The app throws hard situations at you: <I>"You're at a wedding and the host hands you dessert personally — does the vow still apply?"</I> Answer honestly: followed / violated / exempt. (With the AI button, these situations are written for your exact vow.) This is where you discover the holes in your vow before life does.</Step>
          <Step n="Exceptions & Grace">If you answered "exempt" anywhere, you must write the exception down as a real rule (e.g. "Weddings and festivals are exempt"). You can also include <B>Grace</B> — one free pass per 30 days, no questions asked but a journal note required. Skip it if you want the vow strict.</Step>
          <Step n="Severity">What happens when you slip — decided now, while you're calm, not later while you're rationalizing. Tap <B>"Use sensible defaults"</B>: 1 slip a month → write a reflection; 2 → cooldown; 3 → the vow itself goes under review (it's clearly not working as written); 5 → your household gets told.</Step>
          <Step n="Review date">Pick how often you'll re-examine the vow — monthly, quarterly, yearly. "Never" isn't offered: an unexamined rule rots. For a first vow, quarterly is right; weekly means re-deciding it 52 times a year.</Step>
          <Step n="Declaration">A checklist restating everything you just committed to. Tick every box. Then it's inscribed — and live.</Step>
        </Section>

        <Section title="4 · Living with it, day to day">
          <P>Each day, on the vow's card:</P>
          <UL items={[
            "Kept it? Tap \"Kept today\". A bead fills. That's the whole daily ritual — two seconds.",
            "Slipped? Tap \"Lapsed today?\" and write what happened. The reason goes to your Journal, and the slip is counted against your severity tiers automatically.",
            "Forgot to check in yesterday? The card will show \"[date]'s bead is unmarked — Resolve\". You choose: it was kept, use Grace, or accept the lapse (mala restarts). You can't just skip days silently.",
          ]} />
          <P>On shared vows, you and your partner each track your own beads — your streak is yours.</P>
        </Section>

        <Section title="5 · Grace — the planned mercy">
          <P>Grace is a pre-agreed free pass: <B>once per vow per 30 days</B>, if (and only if) you included it when creating the vow. Using it preserves your mala, but you must write down why, and it's marked in your journal as Grace. It's mercy you negotiated with yourself in advance — not a loophole invented in the moment. No Grace button on a vow? Past-you chose strictness. That was the deal.</P>
        </Section>

        <Section title="6 · When you slip — what happens automatically">
          <P>Say you eat dessert three nights in one month. With the default tiers:</P>
          <UL items={[
            "Slip 1 → Minor: you write what happened (done already, when you reported it).",
            "Slip 2 → Moderate: a cooldown is recorded — the pattern is now on the record.",
            "Slip 3 → Major: the app moves the vow to UNDER REVIEW by itself. This is the app telling you: stop white-knuckling; the vow as written isn't working. Amend it or recommit.",
            "Slip 5 → Critical: it becomes household business, visible to your partner.",
          ]} />
          <P>The count uses a rolling 30-day window — slips older than a month stop counting against you. Return to keeping the vow and the ladder resets itself.</P>
        </Section>

        <Section title="7 · Shared vows — the four-day gauntlet">
          <P>Proposing a household vow starts a deliberately slow process. Binding your partner shouldn't be an impulse:</P>
          <Step n="1 · Locked">The moment you propose it, the text freezes. Even you can't touch it.</Step>
          <Step n="2 · Challenge (2 days min)">Your partner poses their own hard scenarios — <I>"What about my birthday cake?"</I> — and you must answer at least one, in writing, on the record.</Step>
          <Step n="3 · Objection (1 day min)">They can formally object, but must point at the specific part they disagree with — no vague vetoes.</Step>
          <Step n="4 · Vote">Both of you must approve (unanimous). Either can veto.</Step>
          <Step n="5 · Cooling-off (1 day)">Even after a yes — one day of silence. Then it activates for you both.</Step>
          <P>Every challenge, answer, objection, and vote is kept forever in the vow's history. The waiting periods are enforced by the database — there is no skip button, on purpose.</P>
        </Section>

        <Section title="8 · Reviews — the scheduled honesty check">
          <P>On the date you chose, the vow automatically comes up for review. Three buttons, three honest outcomes:</P>
          <UL items={[
            "Recommit — it's working; keep it exactly as written. Next review scheduled.",
            "Amend — the wording needs fixing. A version 2 is drafted (you go straight back into the wizard, pre-filled); version 1 is archived, never deleted.",
            "Retire — its work is done, or it was wrong. You must write why, and that reason stays on record forever.",
          ]} />
          <P>You can also pause (suspend) an active vow from its history view — no check-ins, no lapses counted — and reactivate it when ready. Life happens; suspension is honest, silent abandonment isn't.</P>
        </Section>

        <Section title="9 · Journal, Dashboard, and tapping a vow">
          <UL items={[
            "Journal tab — every lapse reason and Grace note, newest first. A record of return, not of shame.",
            "Dashboard tab — streaks for every vow, your slip trend, anything needing attention, and proposals waiting on you.",
            "Tap any vow's title — opens its full record: the exact rules you set, every version, every stress-test answer, every ratification event, every consequence. Nothing about a vow is ever hidden or lost.",
          ]} />
        </Section>

        <Section title="10 · Notifications">
          <UL items={[
            "Red badges on the bottom tabs appear whenever something needs you — a vow due for review, a proposal awaiting your vote.",
            "Tap the bell (top-left) to get a daily reminder on this device even when the app is closed. Each person enables it on their own phone.",
            "iPhone users: first install the app (Share → Add to Home Screen), open it from the home screen, then tap the bell.",
          ]} />
        </Section>

        <Section title="11 · Common questions">
          <FAQ q="Why 108 beads? Why not 100?">108 is the traditional bead count of a prayer mala, used in Hindu and Buddhist practice for centuries. The app keeps the traditional number. Functionally it's just a long streak milestone (~3.5 months) — nothing happens at 108 except quiet celebration and a fresh mala.</FAQ>
          <FAQ q="Do I have to do something when a mala completes, or at bead 108?">No. Nothing is due, ever, from the beads. They only display your streak. The only dates that ask anything of you are the daily check-in and the review date you chose.</FAQ>
          <FAQ q="Why can't I just edit my vow?">Because then it isn't a vow — it's a note. Changing it costs a formal amendment with the old version kept on record. That cost is what makes the commitment real.</FAQ>
          <FAQ q="I missed three days completely. Am I ruined?">No. The card walks you through the missed days one at a time — kept, Grace, or accept the lapse. An accepted lapse restarts the mala. Your journal keeps the full story either way; the app has no shame mechanic, only honesty mechanics.</FAQ>
          <FAQ q="Why does my own vow not need my partner's approval?">Personal vows bind only you. Approval exists only for shared vows, because those bind someone who didn't write them.</FAQ>
          <FAQ q="Can we speed up the shared-vow waiting periods?">No — they're enforced by the database, not the buttons. A rule that binds your household should cost a few days of thought.</FAQ>
          <FAQ q="What if my partner vetoes?">The proposal stays blocked while the veto stands. The objection they filed says exactly which part they disagree with — that's your conversation starter. Amend and re-propose, or let it go.</FAQ>
          <FAQ q="What's the difference between suspending and retiring?">Suspending is a pause — reactivate anytime, history intact. Retiring is the end — permanent, with a written reason. Suspend for a hospital stay; retire when the vow has served its purpose.</FAQ>
        </Section>

        <button className="btn-primary" style={{ width: "100%", marginTop: 16, background: "var(--turmeric)", borderColor: "var(--turmeric)" }} onClick={onClose}>
          Close the manual
        </button>
    </Modal>
  );
}

function Section({ title, children, open = false }) {
  return (
    <details className="manual-section" open={open}>
      <summary>{title}</summary>
      <div style={{ paddingTop: 10 }}>{children}</div>
    </details>
  );
}

function P({ children }) {
  return <p style={{ fontSize: 14, lineHeight: 1.65, marginBottom: 10 }}>{children}</p>;
}
function B({ children }) {
  return <strong style={{ fontWeight: 600 }}>{children}</strong>;
}
function I({ children }) {
  return <em>{children}</em>;
}
function UL({ items }) {
  return (
    <ul style={{ paddingLeft: 18, marginBottom: 10 }}>
      {items.map((it, i) => <li key={i} style={{ fontSize: 14, lineHeight: 1.6, marginBottom: 6 }}>{it}</li>)}
    </ul>
  );
}
function Callout({ children }) {
  return (
    <p style={{ fontSize: 14, lineHeight: 1.6, padding: 10, border: "1px solid var(--turmeric)", background: "#c9a22711", marginBottom: 12 }}>{children}</p>
  );
}
function Step({ n, children }) {
  return (
    <div style={{ marginBottom: 10 }}>
      <p className="mono" style={{ fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--sindoor)", marginBottom: 2 }}>{n}</p>
      <p style={{ fontSize: 14, lineHeight: 1.6, margin: 0 }}>{children}</p>
    </div>
  );
}
function FAQ({ q, children }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <p style={{ fontSize: 14, fontWeight: 600, marginBottom: 2 }}>{q}</p>
      <p style={{ fontSize: 14, lineHeight: 1.6, color: "var(--ink-soft)", margin: 0 }}>{children}</p>
    </div>
  );
}
