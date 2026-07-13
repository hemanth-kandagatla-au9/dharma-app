import { supabase } from "../supabaseClient";

// ---------- Auth ----------
export async function signUp(email, password, name) {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  if (data.user) {
    await supabase.from("profiles").upsert({ id: data.user.id, name });
  }
  return data;
}

export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signInWithGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({ provider: "google" });
  if (error) throw error;
}

export async function signInWithMagicLink(email) {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin },
  });
  if (error) throw error;
}

export async function signOut() {
  await supabase.auth.signOut();
}

export function onAuthChange(callback) {
  return supabase.auth.onAuthStateChange((_event, session) => callback(session));
}

export async function getSession() {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

// ---------- Profile ----------
export async function getProfile(userId) {
  const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function upsertProfile(userId, name) {
  const { error } = await supabase.from("profiles").upsert({ id: userId, name });
  if (error) throw error;
}

// ---------- Households ----------
function genInviteCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

export async function createHousehold(userId, name) {
  const invite_code = genInviteCode();
  const { data, error } = await supabase
    .from("households")
    .insert({ name, created_by: userId, invite_code })
    .select()
    .single();
  if (error) throw error;
  await supabase.from("household_members").insert({ household_id: data.id, user_id: userId, role: "admin" });
  return data;
}

export async function joinHousehold(userId, inviteCode) {
  const { data: household, error } = await supabase
    .from("households")
    .select("*")
    .eq("invite_code", inviteCode.trim().toUpperCase())
    .maybeSingle();
  if (error) throw error;
  if (!household) throw new Error("No household found with that invite code.");
  const { error: joinErr } = await supabase
    .from("household_members")
    .insert({ household_id: household.id, user_id: userId, role: "member" });
  if (joinErr && joinErr.code !== "23505") throw joinErr; // ignore duplicate join
  return household;
}

export async function getMyHouseholds(userId) {
  const { data, error } = await supabase
    .from("household_members")
    .select("household_id, role, households(id, name, invite_code, quorum_type, veto_enabled)")
    .eq("user_id", userId);
  if (error) throw error;
  return data.map((r) => ({ ...r.households, role: r.role }));
}

export async function getHouseholdMembers(householdId) {
  const { data, error } = await supabase
    .from("household_members")
    .select("user_id, joined_at, profiles(id, name)")
    .eq("household_id", householdId)
    .order("joined_at", { ascending: true });
  if (error) throw error;
  return data.map((r) => ({ ...r.profiles, joined_at: r.joined_at }));
}

// ---------- Tags ----------
export async function getTags(space, scopeId) {
  const q = supabase.from("tags").select("*").order("name", { ascending: true });
  const { data, error } = space === "personal" ? await q.eq("owner_id", scopeId) : await q.eq("household_id", scopeId);
  if (error) throw error;
  return data;
}

export async function addTag(space, scopeId, name) {
  const row =
    space === "personal"
      ? { space, owner_id: scopeId, name: name.trim() }
      : { space, household_id: scopeId, name: name.trim() };
  const { data, error } = await supabase.from("tags").insert(row).select().single();
  if (error) throw error;
  return data;
}

export async function renameTag(tagId, name) {
  const { error } = await supabase.from("tags").update({ name: name.trim() }).eq("id", tagId);
  if (error) throw error;
}

export async function deleteTag(tagId) {
  const { error } = await supabase.from("tags").delete().eq("id", tagId);
  if (error) throw error;
}

async function attachTags(table, idColumn, id, tagIds) {
  if (!tagIds?.length) return;
  const rows = tagIds.map((tag_id) => ({ [idColumn]: id, tag_id }));
  const { error } = await supabase.from(table).insert(rows);
  if (error) throw error;
}

// ---------- Dharma (write-once vow: create/propose/ratify only, ever) ----------
export async function getPersonalDharmas(userId) {
  const { data, error } = await supabase
    .from("dharmas")
    .select("*, dharma_tags(tags(id,name))")
    .eq("space", "personal")
    .eq("owner_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map((d) => ({ ...d, tags: d.dharma_tags.map((x) => x.tags) }));
}

export async function getSharedDharmas(householdId) {
  const { data, error } = await supabase
    .from("dharmas")
    .select("*, dharma_tags(tags(id,name)), creator:profiles!dharmas_created_by_fkey(name)")
    .eq("space", "shared")
    .eq("household_id", householdId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map((d) => ({
    ...d,
    tags: d.dharma_tags.map((x) => x.tags),
    creatorName: d.creator?.name,
  }));
}

// ---------- Dharma wizard: draft creation + incremental fill-in ----------
// The wizard always creates a DRAFT row first, then updates it in place
// across steps (allowed only while status = 'DRAFT', per RLS), then hands
// off to advanceDharmaStatus/the ratification workflow at the end.
export async function createDharmaDraft(userId, { space, householdId, title, tagIds }) {
  const row =
    space === "personal"
      ? { space, owner_id: userId, title, status: "DRAFT", created_by: userId }
      : { space, household_id: householdId, title, status: "DRAFT", created_by: userId };
  const { data, error } = await supabase.from("dharmas").insert(row).select().single();
  if (error) throw error;
  await attachTags("dharma_tags", "dharma_id", data.id, tagIds);
  return data;
}

export async function updateDharmaDraft(dharmaId, fields) {
  const { data, error } = await supabase.from("dharmas").update(fields).eq("id", dharmaId).select().single();
  if (error) throw error;
  return data;
}

export async function getDharma(dharmaId) {
  const { data, error } = await supabase.from("dharmas").select("*").eq("id", dharmaId).single();
  if (error) throw error;
  return data;
}

// Only DRAFT rows are deletable (RLS-enforced) — an unfinished draft was
// never vowed. Inscribed dharmas have no delete path, ever.
export async function deleteDharmaDraft(dharmaId) {
  const { error } = await supabase.from("dharmas").delete().eq("id", dharmaId).eq("status", "DRAFT");
  if (error) throw error;
}

// ---------- Dharma status transitions (server-side RPC only) ----------
export async function advanceDharmaStatus(dharmaId, targetStatus) {
  const { error } = await supabase.rpc("advance_dharma_status", { p_dharma_id: dharmaId, p_target_status: targetStatus });
  if (error) throw error;
}

export async function retireDharma(dharmaId, reason) {
  const { error } = await supabase.rpc("retire_dharma", { p_dharma_id: dharmaId, p_reason: reason });
  if (error) throw error;
}

export async function amendDharma(dharmaId, newFields) {
  const { data, error } = await supabase.rpc("amend_dharma", { p_dharma_id: dharmaId, p_new_fields: newFields });
  if (error) throw error;
  return data; // new dharma id
}

export async function checkDueReviews(userId) {
  const { data, error } = await supabase.rpc("check_due_reviews", { p_user_id: userId });
  if (error) throw error;
  return data;
}

// ---------- Scenario stress-test ----------
export async function addScenarioResponse(dharmaId, { scenario_text, category, source, answer, exemption_reasoning }) {
  const { data, error } = await supabase
    .from("dharma_scenario_responses")
    .insert({ dharma_id: dharmaId, scenario_text, category, source, answer, exemption_reasoning })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function getScenarioResponses(dharmaId) {
  const { data, error } = await supabase
    .from("dharma_scenario_responses")
    .select("*")
    .eq("dharma_id", dharmaId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

// ---------- Household impact assessment (shared dharmas only) ----------
export async function getActiveSharedDharmasForConflictCheck(householdId, excludeDharmaId) {
  const { data, error } = await supabase
    .from("dharmas")
    .select("id, title, category, measurability_type, violation_condition")
    .eq("space", "shared")
    .eq("household_id", householdId)
    .eq("status", "ACTIVE")
    .neq("id", excludeDharmaId);
  if (error) throw error;
  return data;
}

// ---------- Ratification workflow (5-stage) ----------
export async function getRatificationState(dharmaId) {
  const { data, error } = await supabase.from("dharma_ratification_state").select("*").eq("dharma_id", dharmaId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function getRatificationLog(dharmaId) {
  const { data, error } = await supabase
    .from("dharma_ratifications")
    .select("*, profiles(name)")
    .eq("dharma_id", dharmaId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

export async function submitScenarioChallenge(dharmaId, scenarioText) {
  const { data, error } = await supabase.rpc("submit_scenario_challenge", { p_dharma_id: dharmaId, p_scenario_text: scenarioText });
  if (error) throw error;
  return data;
}

export async function respondToScenarioChallenge(challengeId, responseText) {
  const { error } = await supabase.rpc("respond_to_scenario_challenge", { p_challenge_id: challengeId, p_response_text: responseText });
  if (error) throw error;
}

export async function advanceToObjectionWindow(dharmaId) {
  const { error } = await supabase.rpc("advance_to_objection_window", { p_dharma_id: dharmaId });
  if (error) throw error;
}

export async function raiseObjection(dharmaId, wizardPhase, objectionText) {
  const { data, error } = await supabase.rpc("raise_objection", { p_dharma_id: dharmaId, p_wizard_phase: wizardPhase, p_objection_text: objectionText });
  if (error) throw error;
  return data;
}

export async function advanceToVoting(dharmaId) {
  const { error } = await supabase.rpc("advance_to_voting", { p_dharma_id: dharmaId });
  if (error) throw error;
}

export async function castVote(dharmaId, vote) {
  const { error } = await supabase.rpc("cast_vote", { p_dharma_id: dharmaId, p_vote: vote });
  if (error) throw error;
}

export async function finalizeRatification(dharmaId) {
  const { error } = await supabase.rpc("finalize_ratification", { p_dharma_id: dharmaId });
  if (error) throw error;
}

// ---------- Consequence events (Phase 8: fired automatically on check-in) ----------
export async function getConsequenceEvents(dharmaId) {
  const { data, error } = await supabase
    .from("dharma_consequence_events")
    .select("*")
    .eq("dharma_id", dharmaId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

// ---------- Dharma history (versions, checkins, scenario trail, ratification trail) ----------
export async function getDharmaHistory(dharmaId) {
  const { data: dharma, error } = await supabase.from("dharmas").select("*").eq("id", dharmaId).single();
  if (error) throw error;

  const versions = [];
  let cursor = dharma;
  while (cursor.parent_dharma_id) {
    const { data: parent, error: pErr } = await supabase.from("dharmas").select("*").eq("id", cursor.parent_dharma_id).single();
    if (pErr) throw pErr;
    versions.unshift(parent);
    cursor = parent;
  }
  versions.push(dharma);
  let child = dharma;
  // walk forward too, in case we were asked about an older version
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { data: next } = await supabase.from("dharmas").select("*").eq("parent_dharma_id", child.id).maybeSingle();
    if (!next) break;
    versions.push(next);
    child = next;
  }

  const [scenarioResponses, ratificationLog, consequenceEvents] = await Promise.all([
    getScenarioResponses(dharmaId),
    dharma.space === "shared" ? getRatificationLog(dharmaId) : Promise.resolve([]),
    getConsequenceEvents(dharmaId),
  ]);

  return { dharma, versions, scenarioResponses, ratificationLog, consequenceEvents };
}

// ---------- Dharma check-ins (tracking lives on the dharma itself) ----------
async function upsertDharmaCheckinRow(userId, dharmaId, date, status, note) {
  const { data, error } = await supabase
    .from("dharma_checkins")
    .upsert({ user_id: userId, dharma_id: dharmaId, date, status, note: note || "" }, { onConflict: "dharma_id,user_id,date" })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function markDharmaDone(userId, dharmaId, date) {
  return upsertDharmaCheckinRow(userId, dharmaId, date, "done", "");
}

export async function reportDharmaLapse(userId, dharmaId, date, reason) {
  const trimmed = (reason || "").trim();
  if (!trimmed) throw new Error("A reason is required to report a lapse.");
  const checkin = await upsertDharmaCheckinRow(userId, dharmaId, date, "lapsed", trimmed);
  await addDharmaReflection(userId, checkin.id, trimmed);
  return checkin;
}

// Grace: only available if the dharma's exceptions include a grace entry
// (set in the wizard); one per rolling 30-day window, per dharma.
export async function invokeDharmaGrace(userId, dharmaId, date, reason) {
  const trimmed = (reason || "").trim();
  if (!trimmed) throw new Error("A reason is required to invoke Grace.");

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  const { count, error: countErr } = await supabase
    .from("dharma_checkins")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("dharma_id", dharmaId)
    .eq("status", "grace")
    .gte("date", cutoffStr);
  if (countErr) throw countErr;
  if (count > 0) throw new Error("Grace was already used in the last 30 days for this dharma.");

  const checkin = await upsertDharmaCheckinRow(userId, dharmaId, date, "grace", trimmed);
  await addDharmaReflection(userId, checkin.id, trimmed);
  return checkin;
}

// map of dharma_id -> { lastGraceDate, available } within the rolling 30-day window
export async function getGraceStatus(userId) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from("dharma_checkins")
    .select("dharma_id, date")
    .eq("user_id", userId)
    .eq("status", "grace")
    .order("date", { ascending: false });
  if (error) throw error;

  const map = {};
  for (const c of data) {
    if (!(c.dharma_id in map)) {
      map[c.dharma_id] = { lastGraceDate: c.date, available: c.date < cutoffStr };
    }
  }
  return map;
}

export async function getDharmaCheckinsSince(userId, dharmaId, sinceDate) {
  const { data, error } = await supabase
    .from("dharma_checkins")
    .select("*")
    .eq("user_id", userId)
    .eq("dharma_id", dharmaId)
    .gte("date", sinceDate)
    .order("date", { ascending: true });
  if (error) throw error;
  return data;
}

// ---------- Dharma reflections (Journal) ----------
export async function addDharmaReflection(userId, checkinId, note) {
  const { error } = await supabase.from("dharma_reflections").insert({ user_id: userId, checkin_id: checkinId, note });
  if (error) throw error;
}

export async function getDharmaReflections(userId) {
  const { data, error } = await supabase
    .from("dharma_reflections")
    .select("*, dharma_checkins(dharma_id, date, status, dharmas(title))")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}
