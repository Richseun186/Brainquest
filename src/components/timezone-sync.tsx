"use client";

import { useEffect, useRef } from "react";
import { syncTimezone } from "@/server/actions/profile";

/**
 * Silently align the stored timezone with the device's, so the student's daily
 * reset happens at *their* midnight rather than Africa/Lagos by default.
 */
export function TimezoneSync({ serverTimezone, signedIn }: { serverTimezone: string; signedIn: boolean }) {
  const done = useRef(false);

  useEffect(() => {
    if (!signedIn || done.current) return;
    done.current = true;
    try {
      const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (browserTz && browserTz !== serverTimezone) {
        void syncTimezone({ timezone: browserTz });
      }
    } catch {
      // Ignore — server fallback (Africa/Lagos) is fine.
    }
  }, [serverTimezone, signedIn]);

  return null;
}
