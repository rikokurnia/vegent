"use client";

import { useSyncExternalStore } from "react";

type Preferences = {
  motion: boolean;
  settlementNotices: boolean;
};

const key = "vegent.dashboard.preferences";
const changed = "vegent:preferences";
const defaults: Preferences = { motion: true, settlementNotices: true };

function snapshot() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function subscribe(listener: () => void) {
  function storageChanged(event: StorageEvent) {
    if (event.key === key || event.key === null) listener();
  }
  window.addEventListener("storage", storageChanged);
  window.addEventListener(changed, listener);
  return () => {
    window.removeEventListener("storage", storageChanged);
    window.removeEventListener(changed, listener);
  };
}

export function useDashboardPreferences(): Preferences {
  const value = useSyncExternalStore(subscribe, snapshot, () => null);
  try {
    const preferences = value ? JSON.parse(value) : defaults;
    return {
      motion: preferences?.motion !== false,
      settlementNotices: preferences?.settlementNotices !== false,
    };
  } catch {
    return defaults;
  }
}

export function saveDashboardPreferences(preferences: Preferences) {
  localStorage.setItem(key, JSON.stringify(preferences));
  window.dispatchEvent(new Event(changed));
}
