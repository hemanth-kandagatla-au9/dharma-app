// Lightweight, server-free daily reminders using the browser Notification API.
// This nudges you to keep your vows while the app has been opened at least
// once that day. (A true push-when-fully-closed reminder needs a push server,
// which this simplified app intentionally doesn't run.)

const PREF_KEY = "dharma-reminders";

export function remindersSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

export function remindersEnabled() {
  return remindersSupported() && localStorage.getItem(PREF_KEY) === "on" && Notification.permission === "granted";
}

export async function enableReminders() {
  if (!remindersSupported()) throw new Error("This browser doesn't support notifications.");
  let perm = Notification.permission;
  if (perm !== "granted") perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Notifications were blocked. Enable them for this site in your browser settings.");
  localStorage.setItem(PREF_KEY, "on");
  return true;
}

export function disableReminders() {
  localStorage.setItem(PREF_KEY, "off");
}

// Fire at most one reminder per calendar day, and only when something is still
// unkept. Safe to call on every app open / after any check-in.
export function maybeRemind(unkeptCount) {
  if (!remindersEnabled() || unkeptCount <= 0) return;
  const today = new Date().toISOString().slice(0, 10);
  const stamp = localStorage.getItem("dharma-reminded-on");
  if (stamp === today) return;
  localStorage.setItem("dharma-reminded-on", today);
  try {
    new Notification("Dharma — vows to keep", {
      body: unkeptCount === 1 ? "1 vow still to keep today." : `${unkeptCount} vows still to keep today.`,
      tag: "dharma-daily",
      icon: "/icon-192.png",
    });
  } catch {
    /* notifications can throw on some platforms; ignore */
  }
}
