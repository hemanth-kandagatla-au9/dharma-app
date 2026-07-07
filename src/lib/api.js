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
    .select("household_id, role, households(id, name, invite_code)")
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
    .select("*, dharma_tags(tags(id,name)), dharma_ratifications(user_id), creator:profiles!dharmas_created_by_fkey(name)")
    .eq("space", "shared")
    .eq("household_id", householdId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map((d) => ({
    ...d,
    tags: d.dharma_tags.map((x) => x.tags),
    ratifiedBy: d.dharma_ratifications.map((x) => x.user_id),
    creatorName: d.creator?.name,
  }));
}

export async function addPersonalDharma(userId, { title, description, tagIds }) {
  const { data, error } = await supabase
    .from("dharmas")
    .insert({ space: "personal", owner_id: userId, title, description, status: "active", created_by: userId })
    .select()
    .single();
  if (error) throw error;
  await attachTags("dharma_tags", "dharma_id", data.id, tagIds);
  return data;
}

export async function proposeSharedDharma(userId, householdId, { title, description, tagIds }) {
  const { data, error } = await supabase
    .from("dharmas")
    .insert({ space: "shared", household_id: householdId, title, description, status: "pending", created_by: userId })
    .select()
    .single();
  if (error) throw error;
  await attachTags("dharma_tags", "dharma_id", data.id, tagIds);
  await supabase.from("dharma_ratifications").insert({ dharma_id: data.id, user_id: userId });
  return data;
}

export async function ratifyDharma(userId, dharmaId) {
  // activation to 'active' happens server-side via a trigger once every
  // member has ratified — this call never updates the dharma row itself.
  const { error } = await supabase.from("dharma_ratifications").insert({ dharma_id: dharmaId, user_id: userId });
  if (error && error.code !== "23505") throw error;
}

// ---------- Practice (tracked, editable, gracable) ----------
export async function getPersonalPractices(userId) {
  const { data, error } = await supabase
    .from("practices")
    .select("*, practice_tags(tags(id,name))")
    .eq("space", "personal")
    .eq("owner_id", userId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data.map((p) => ({ ...p, tags: p.practice_tags.map((x) => x.tags) }));
}

export async function getSharedPractices(householdId) {
  const { data, error } = await supabase
    .from("practices")
    .select("*, practice_tags(tags(id,name))")
    .eq("space", "shared")
    .eq("household_id", householdId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data.map((p) => ({ ...p, tags: p.practice_tags.map((x) => x.tags) }));
}

export async function addPersonalPractice(userId, { title, description, goal_type, weekly_target_count, mala_length, tagIds }) {
  const { data, error } = await supabase
    .from("practices")
    .insert({
      space: "personal",
      owner_id: userId,
      title,
      description,
      goal_type,
      weekly_target_count: goal_type === "weekly_target" ? weekly_target_count : null,
      mala_length,
      status: "active",
      created_by: userId,
    })
    .select()
    .single();
  if (error) throw error;
  await attachTags("practice_tags", "practice_id", data.id, tagIds);
  return data;
}

export async function addSharedPractice(userId, householdId, { title, description, goal_type, weekly_target_count, mala_length, tagIds }) {
  const { data, error } = await supabase
    .from("practices")
    .insert({
      space: "shared",
      household_id: householdId,
      title,
      description,
      goal_type,
      weekly_target_count: goal_type === "weekly_target" ? weekly_target_count : null,
      mala_length,
      status: "active", // no ratification for practices: mutual encouragement, not a binding vow
      created_by: userId,
    })
    .select()
    .single();
  if (error) throw error;
  await attachTags("practice_tags", "practice_id", data.id, tagIds);
  return data;
}

export async function updatePracticeStatus(practiceId, status) {
  const { error } = await supabase.from("practices").update({ status }).eq("id", practiceId);
  if (error) throw error;
}

// ---------- Practice checkins ----------
async function upsertPracticeCheckinRow(userId, practiceId, date, status, note) {
  const { data, error } = await supabase
    .from("practice_checkins")
    .upsert({ user_id: userId, practice_id: practiceId, date, status, note: note || "" }, { onConflict: "practice_id,user_id,date" })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function markPracticeDone(userId, practiceId, date) {
  return upsertPracticeCheckinRow(userId, practiceId, date, "done", "");
}

export async function reportPracticeLapse(userId, practiceId, date, reason) {
  const trimmed = (reason || "").trim();
  if (!trimmed) throw new Error("A reason is required to report a lapse.");
  const checkin = await upsertPracticeCheckinRow(userId, practiceId, date, "lapsed", trimmed);
  await addPracticeReflection(userId, checkin.id, trimmed);
  return checkin;
}

// Grace: one per rolling 30-day window, per practice (not lifetime-once).
export async function invokePracticeGrace(userId, practiceId, date, reason) {
  const trimmed = (reason || "").trim();
  if (!trimmed) throw new Error("A reason is required to invoke Grace.");

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  const { count, error: countErr } = await supabase
    .from("practice_checkins")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("practice_id", practiceId)
    .eq("status", "grace")
    .gte("date", cutoffStr);
  if (countErr) throw countErr;
  if (count > 0) throw new Error("Grace was already used in the last 30 days for this practice.");

  const checkin = await upsertPracticeCheckinRow(userId, practiceId, date, "grace", trimmed);
  await addPracticeReflection(userId, checkin.id, trimmed);
  return checkin;
}

// map of practice_id -> { lastGraceDate, available } within the rolling 30-day window
export async function getGraceStatus(userId) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from("practice_checkins")
    .select("practice_id, date")
    .eq("user_id", userId)
    .eq("status", "grace")
    .order("date", { ascending: false });
  if (error) throw error;

  const map = {};
  for (const c of data) {
    if (!(c.practice_id in map)) {
      map[c.practice_id] = { lastGraceDate: c.date, available: c.date < cutoffStr };
    }
  }
  return map;
}

export async function getPracticeCheckinsSince(userId, practiceId, sinceDate) {
  const { data, error } = await supabase
    .from("practice_checkins")
    .select("*")
    .eq("user_id", userId)
    .eq("practice_id", practiceId)
    .gte("date", sinceDate)
    .order("date", { ascending: true });
  if (error) throw error;
  return data;
}

// ---------- Practice reflections (Journal) ----------
export async function addPracticeReflection(userId, checkinId, note) {
  const { error } = await supabase.from("practice_reflections").insert({ user_id: userId, checkin_id: checkinId, note });
  if (error) throw error;
}

export async function getPracticeReflections(userId) {
  const { data, error } = await supabase
    .from("practice_reflections")
    .select("*, practice_checkins(practice_id, date, status, practices(title))")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}
