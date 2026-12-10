import { useCallback, useEffect, useRef, useState } from "react";
import { profileService } from "../api/profileService";
import { listenToProfileUpdates, notifyProfileUpdated as globalNotifyProfileUpdated } from "../lib/profileSync";
import type { EmployeeProfile } from "../types/profile.types";

let cache: EmployeeProfile | null = null;
let inflight: Promise<EmployeeProfile> | null = null;

async function fetchProfile(force = false): Promise<EmployeeProfile> {
  if (!force && cache) return cache;
  if (!force && inflight) return inflight;
  inflight = profileService
    .getMyProfile()
    .then((p) => {
      cache = p;
      return p;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Notify all profile listeners globally. */
export function notifyProfileUpdated() {
  cache = null;
  globalNotifyProfileUpdated();
}

export function useMyProfile() {
  const [profile, setProfile] = useState<EmployeeProfile | null>(cache);
  const [loading, setLoading] = useState(!cache);
  const updateVersionRef = useRef(0);

  const load = useCallback(async (force = false) => {
    setLoading(true);
    const versionAtDispatch = updateVersionRef.current;
    try {
      const p = await fetchProfile(force);
      if (updateVersionRef.current === versionAtDispatch) {
        setProfile(p);
      }
    } catch {
      if (updateVersionRef.current === versionAtDispatch) {
        setProfile(null);
      }
    } finally {
      if (updateVersionRef.current === versionAtDispatch) {
        setLoading(false);
      }
    }
  }, []);

  const refetch = useCallback(() => {
    cache = null;
    load(true);
  }, [load]);

  useEffect(() => {
    load();

    const unsubscribe = listenToProfileUpdates((update) => {
      if (update) {
        setProfile((prev) => {
          if (!prev) return prev;
          if (update.userId != null && String(update.userId) !== String(prev.id)) {
            return prev;
          }
          cache = null;
          updateVersionRef.current += 1;
          setTimeout(() => load(true), 350);
          return {
            ...prev,
            fullName: update.fullName ?? prev.fullName,
            avatarUrl: update.avatarUrl !== undefined ? (update.avatarUrl ?? undefined) : prev.avatarUrl,
            avatarPresetId: update.avatarPresetId !== undefined ? (update.avatarPresetId ?? undefined) : prev.avatarPresetId,
          };
        });
      } else {
        cache = null;
        updateVersionRef.current += 1;
        setTimeout(() => load(true), 350);
      }
    });

    return () => unsubscribe();
  }, [load]);

  return { profile, loading, refetch };
}
