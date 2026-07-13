import { supabase } from "../supabaseClient";

// Web Push subscription management. The VAPID public key identifies this
// app to the browser's push service; the private half lives only in the
// Supabase Edge Function that sends notifications.

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY;

export function isPushSupported() {
  return Boolean(VAPID_PUBLIC_KEY) && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function isPushEnabled() {
  return isPushSupported() && Notification.permission === "granted";
}

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export async function enablePush(userId) {
  if (!isPushSupported()) throw new Error("Push notifications aren't supported here.");

  // In dev (`npm run dev`) no service worker is registered, and awaiting
  // `.ready` would hang forever — fail fast with a useful message instead.
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) {
    throw new Error("Reminders need the installed or deployed app — they can't be enabled from the dev server.");
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notification permission was declined.");
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    });
  }

  const { error } = await supabase
    .from("push_subscriptions")
    .upsert(
      { user_id: userId, subscription: subscription.toJSON() },
      { onConflict: "user_id,endpoint", ignoreDuplicates: true }
    );
  if (error && error.code !== "23505") throw error;
  return subscription;
}

export async function disablePush(userId) {
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return;
  const subscription = await registration.pushManager.getSubscription();
  if (subscription) {
    await supabase
      .from("push_subscriptions")
      .delete()
      .eq("user_id", userId)
      .eq("endpoint", subscription.endpoint);
    await subscription.unsubscribe();
  }
}
