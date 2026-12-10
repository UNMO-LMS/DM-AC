export interface ProfileUpdatePayload {
    userId?: number | string | null;
    fullName?: string | null;
    avatarUrl?: string | null;
    avatarPresetId?: string | null;
}

export const PROFILE_UPDATED_EVENT = "mrp:profile-updated";
export const AUTH_LOGOUT_EVENT = "mrp:auth-logout";
const AUTH_LOGOUT_STORAGE_KEY = "mrp:auth-logout";
const PROFILE_UPDATED_STORAGE_KEY = "mrp:profile-updated-storage";

export function notifyProfileUpdated(update?: ProfileUpdatePayload) {
    window.dispatchEvent(new CustomEvent(PROFILE_UPDATED_EVENT, { detail: update }));
    try {
        localStorage.setItem(PROFILE_UPDATED_STORAGE_KEY, JSON.stringify({ timestamp: Date.now(), update }));
    } catch {
        // ignore
    }
}

export function listenToProfileUpdates(listener: (update?: ProfileUpdatePayload) => void) {
    const handler = (event: Event) => {
        const detail = (event as CustomEvent<ProfileUpdatePayload | undefined>).detail;
        listener(detail);
    };

    const storageHandler = (event: StorageEvent) => {
        if (event.key === PROFILE_UPDATED_STORAGE_KEY && event.newValue) {
            try {
                const parsed = JSON.parse(event.newValue);
                listener(parsed.update);
            } catch {
                listener();
            }
        }
    };

    window.addEventListener(PROFILE_UPDATED_EVENT, handler as EventListener);
    window.addEventListener("storage", storageHandler);

    return () => {
        window.removeEventListener(PROFILE_UPDATED_EVENT, handler as EventListener);
        window.removeEventListener("storage", storageHandler);
    };
}

export function notifyAuthLogout() {
    const payload = String(Date.now());
    localStorage.setItem(AUTH_LOGOUT_STORAGE_KEY, payload);
    window.dispatchEvent(new CustomEvent(AUTH_LOGOUT_EVENT, { detail: payload }));
}

export function listenToAuthLogout(listener: () => void) {
    const onStorage = (event: StorageEvent) => {
        if (event.key === AUTH_LOGOUT_STORAGE_KEY) {
            listener();
        }
    };

    const onEvent = () => listener();

    window.addEventListener(AUTH_LOGOUT_EVENT, onEvent as EventListener);
    window.addEventListener("storage", onStorage);

    return () => {
        window.removeEventListener(AUTH_LOGOUT_EVENT, onEvent as EventListener);
        window.removeEventListener("storage", onStorage);
    };
}
