import { supabase } from "../supabaseClient";

// ============================================================
// A single, small surface for all Supabase access. Components never
// touch `supabase` directly. Everything here maps to one plain idea:
// vows you keep, checked off day by day.
// ============================================================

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

// ---------- Vows ----------
// A vow row: { id, space, title, description, category, cadence, status, ... }
// status is only ever 'ACTIVE' (visible + trackable) or 'ARCHIVED' (kept for
// the record, no longer tracked).
const VOW_COLS = "id, space, owner_id, household_id, created_by, title, description, category, cadence, status, created_at";

export async function getPersonalVows(userId) {
  const { data, error } = await supabase
    .from("dharmas")
    .select(VOW_COLS)
    .eq("space", "personal")
    .eq("owner_id", userId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

export async function getSharedVows(householdId) {
  const { data, error } = await supabase
    .from("dharmas")
    .select(`${VOW_COLS}, creator:profiles!dharmas_created_by_fkey(name)`)
    .eq("space", "shared")
    .eq("household_id", householdId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data.map((d) => ({ ...d, creatorName: d.creator?.name }));
}

// Every vow the user can see, personal + shared, in one list.
export async function getAllVows(userId, householdId) {
  const tasks = [getPersonalVows(userId)];
  if (householdId) tasks.push(getSharedVows(householdId));
  const [personal, shared] = await Promise.all(tasks);
  return [...personal, ...(shared || [])];
}

export async function createVow(userId, { space, householdId, title, description, category, cadence }) {
  const base = {
    title: title.trim(),
    description: (description || "").trim(),
    category: (category || "").trim() || null,
    cadence: cadence || { type: "daily" },
    status: "ACTIVE",
    created_by: userId,
  };
  const row =
    space === "personal"
      ? { ...base, space, owner_id: userId }
      : { ...base, space, household_id: householdId };
  const { data, error } = await supabase.from("dharmas").insert(row).select(VOW_COLS).single();
  if (error) throw error;
  return data;
}

export async function updateVow(id, fields) {
  const patch = { ...fields };
  if (patch.title != null) patch.title = patch.title.trim();
  if (patch.description != null) patch.description = patch.description.trim();
  if (patch.category != null) patch.category = patch.category.trim() || null;
  const { data, error } = await supabase.from("dharmas").update(patch).eq("id", id).select(VOW_COLS).single();
  if (error) throw error;
  return data;
}

export async function archiveVow(id) {
  return updateVow(id, { status: "ARCHIVED" });
}

export async function unarchiveVow(id) {
  return updateVow(id, { status: "ACTIVE" });
}

export async function deleteVow(id) {
  const { error } = await supabase.from("dharmas").delete().eq("id", id);
  if (error) throw error;
}

// ---------- Check-ins (tracking) ----------
export async function getCheckins(userId, dharmaId, sinceDate) {
  const { data, error } = await supabase
    .from("dharma_checkins")
    .select("id, date, status, note")
    .eq("user_id", userId)
    .eq("dharma_id", dharmaId)
    .gte("date", sinceDate)
    .order("date", { ascending: true });
  if (error) throw error;
  return data;
}

export async function markDone(userId, dharmaId, date, note = "") {
  const { data, error } = await supabase
    .from("dharma_checkins")
    .upsert(
      { user_id: userId, dharma_id: dharmaId, date, status: "done", note: note || "" },
      { onConflict: "dharma_id,user_id,date" }
    )
    .select()
    .single();
  if (error) throw error;
  if (note && note.trim()) {
    await addReflection(userId, note.trim(), dharmaId, data.id);
  }
  return data;
}

// Which vows the user has already kept today — powers the "still to keep"
// daily summary and the nav badge. Returns a Set of dharma ids.
export async function getDoneToday(userId, date) {
  const { data, error } = await supabase
    .from("dharma_checkins")
    .select("dharma_id")
    .eq("user_id", userId)
    .eq("date", date)
    .eq("status", "done");
  if (error) throw error;
  return new Set(data.map((r) => r.dharma_id));
}

export async function undoCheckin(userId, dharmaId, date) {
  const { error } = await supabase
    .from("dharma_checkins")
    .delete()
    .eq("user_id", userId)
    .eq("dharma_id", dharmaId)
    .eq("date", date);
  if (error) throw error;
}

// ---------- Journal (reflections) ----------
export async function getReflections(userId) {
  const { data, error } = await supabase
    .from("dharma_reflections")
    .select("id, note, created_at, dharma_id, dharmas(title), dharma_checkins(date, dharmas(title))")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map((r) => ({
    ...r,
    vowTitle: r.dharmas?.title || r.dharma_checkins?.dharmas?.title || null,
  }));
}

export async function addReflection(userId, note, dharmaId = null, checkinId = null) {
  const trimmed = (note || "").trim();
  if (!trimmed) throw new Error("Write something to add a reflection.");
  const { data, error } = await supabase
    .from("dharma_reflections")
    .insert({ user_id: userId, note: trimmed, dharma_id: dharmaId, checkin_id: checkinId })
    .select("id, note, created_at, dharma_id, dharmas(title)")
    .single();
  if (error) throw error;
  return { ...data, vowTitle: data.dharmas?.title || null };
}

export async function deleteReflection(id) {
  const { error } = await supabase.from("dharma_reflections").delete().eq("id", id);
  if (error) throw error;
}
