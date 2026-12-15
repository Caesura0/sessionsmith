/**
 * One-time migration of storage keys from the app's old name (NoteSmith)
 * to SessionSmith. Copies values; the legacy keys are left in place so a
 * rollback never loses data.
 */
const LEGACY_LOCAL_KEYS: Record<string, string> = {
    notesmith_theme: "sessionsmith_theme",
    notesmith_guest_mode: "sessionsmith_guest_mode",
    notesmith_google_token: "sessionsmith_google_token",
    notesmith_google_token_expires: "sessionsmith_google_token_expires",
};

export function migrateLegacyLocalStorage(): void {
    try {
        for (const [oldKey, newKey] of Object.entries(LEGACY_LOCAL_KEYS)) {
            if (localStorage.getItem(newKey) === null) {
                const legacy = localStorage.getItem(oldKey);
                if (legacy !== null) localStorage.setItem(newKey, legacy);
            }
        }
    } catch {
        // Storage unavailable (private mode etc.); nothing to migrate.
    }
}

/** IndexedDB key used by the Zustand store, before and after the rename. */
export const STORE_KEY = "sessionsmith-storage";
export const LEGACY_STORE_KEY = "notesmith-storage";
