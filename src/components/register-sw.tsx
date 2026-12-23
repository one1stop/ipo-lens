"use client";
import { useEffect } from "react";

/** Lets phones install the app and shows the offline page. */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
