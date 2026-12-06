"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicConfig } from "./config";

export function createSupabaseBrowserClient(options?: { detectSessionInUrl?: boolean }) {
  const config = getSupabasePublicConfig();
  if (!config) return null;

  return createBrowserClient(config.url, config.key, {
    auth: {
      flowType: "pkce",
      detectSessionInUrl: options?.detectSessionInUrl,
    },
  });
}
