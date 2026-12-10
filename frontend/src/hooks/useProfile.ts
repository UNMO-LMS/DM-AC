import { useState, useEffect, useCallback } from "react";
import { profileService } from "../api/profileService";
import { notifyProfileUpdated } from "../lib/profileSync";
import type { EmployeeProfile, UpdateProfilePayload } from "../types/profile.types";

export function useProfile() {
  const [profile, setProfile] = useState<EmployeeProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    try {
      const data = await profileService.getMyProfile();
      setProfile(data);
      setError(null);
    } catch {
      setError("Failed to load profile");
    } finally {
      setLoading(false);
    }
  }, []);

  const updateProfile = useCallback(async (payload: UpdateProfilePayload, avatarFile?: File | null) => {
    const updated = await profileService.updateProfile(payload, avatarFile);
    setProfile(updated);
    notifyProfileUpdated({
      userId: updated.id,
      fullName: updated.fullName,
      avatarUrl: updated.avatarUrl ?? undefined,
      avatarPresetId: updated.avatarPresetId ?? undefined,
    });
    return updated;
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  return { profile, loading, error, refetch: fetchProfile, updateProfile };
}
