import { createContext, useContext, useState, useEffect, useCallback } from "react";
import type { ReactNode } from "react";
import { useGoogleLogin } from "@react-oauth/google";
import { toast } from "sonner";
import { pushToDrive, pullFromDrive, clearSyncState, DriveAuthError } from "../utils/googleDriveSync";
import { exportAllAppData, importAllAppData } from "../utils/appDataSync";
import { useAppStore } from "../store/store";

interface AuthContextType {
    isLoggedIn: boolean;
    isGuest: boolean;
    isSyncing: boolean;
    error: string | null;
    login: () => void;
    logout: () => void;
    continueAsGuest: () => void;
    pushData: (force?: boolean) => Promise<void>;
    pullData: () => Promise<boolean>;
}

const GUEST_KEY = "sessionsmith_guest_mode";
const TOKEN_KEY = "sessionsmith_google_token";
const TOKEN_EXPIRES_KEY = "sessionsmith_google_token_expires";

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [isGuest, setIsGuest] = useState<boolean>(() => {
        return localStorage.getItem(GUEST_KEY) === "true";
    });
    const [token, setToken] = useState<string | null>(() => {
        const storedToken = localStorage.getItem(TOKEN_KEY);
        const expiresAt = localStorage.getItem(TOKEN_EXPIRES_KEY);
        if (storedToken && expiresAt) {
            if (Date.now() < parseInt(expiresAt, 10)) {
                return storedToken;
            } else {
                localStorage.removeItem(TOKEN_KEY);
                localStorage.removeItem(TOKEN_EXPIRES_KEY);
            }
        }
        return null;
    });
    const [isSyncing, setIsSyncing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const clearToken = useCallback(() => {
        setToken(null);
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(TOKEN_EXPIRES_KEY);
    }, []);

    // Drop the token the moment it expires, not just on the next page load.
    useEffect(() => {
        if (!token) return;
        const expiresAt = parseInt(localStorage.getItem(TOKEN_EXPIRES_KEY) || "0", 10);
        const remaining = expiresAt - Date.now();
        if (remaining <= 0) {
            clearToken();
            return;
        }
        const id = window.setTimeout(() => {
            clearToken();
            setError("Your Google session has expired. Please sign in again.");
        }, remaining);
        return () => window.clearTimeout(id);
    }, [token, clearToken]);

    const handleSyncError = useCallback((err: unknown, fallback: string) => {
        if (err instanceof DriveAuthError) clearToken();
        setError(err instanceof Error ? err.message || fallback : fallback);
    }, [clearToken]);

    const googleLogin = useGoogleLogin({
        onSuccess: async (tokenResponse) => {
            setToken(tokenResponse.access_token);
            // Signing in from guest mode upgrades the session to a synced one.
            if (localStorage.getItem(GUEST_KEY) === "true") {
                toast.success("Guest Mode is off. You're signed in with Google and cloud sync is on.");
            }
            setIsGuest(false);
            localStorage.removeItem(GUEST_KEY);
            // Default Google Implicit flow tokens expire in 3600 seconds (1 hour)
            const expiresInMs = (tokenResponse.expires_in || 3600) * 1000;
            localStorage.setItem(TOKEN_KEY, tokenResponse.access_token);
            localStorage.setItem(TOKEN_EXPIRES_KEY, (Date.now() + expiresInMs).toString());
            setError(null);
        },
        onError: () => {
            setError("Google Login Failed");
        },
        scope: "https://www.googleapis.com/auth/drive.appdata"
    });

    const login = () => {
        setError(null);
        googleLogin();
    };

    const continueAsGuest = () => {
        setIsGuest(true);
        localStorage.setItem(GUEST_KEY, "true");
        setError(null);
    };

    const logout = () => {
        clearToken();
        clearSyncState();
        setIsGuest(false);
        setError(null);
        localStorage.removeItem(GUEST_KEY);
    };

    const pushData = useCallback(async (force = false) => {
        if (!token) return;
        setIsSyncing(true);
        setError(null);
        try {
            await pushToDrive(token, exportAllAppData(), force);
        } catch (err) {
            handleSyncError(err, "Failed to push to Google Drive");
        } finally {
            setIsSyncing(false);
        }
    }, [token, handleSyncError]);

    const pullData = useCallback(async (): Promise<boolean> => {
        if (!token) return false;
        setIsSyncing(true);
        setError(null);
        try {
            const data = await pullFromDrive(token);
            if (data) {
                importAllAppData(data);
                return true;
            }
            return false;
        } catch (err) {
            handleSyncError(err, "Failed to pull from Google Drive");
            return false;
        } finally {
            setIsSyncing(false);
        }
    }, [token, handleSyncError]);

    // Setup Auto-Save with Debounce
    useEffect(() => {
        if (!token) return;

        let timeoutId: number;

        const unsubscribe = useAppStore.subscribe((state, prevState) => {
            // Check if actual data changed, ignoring hydration state
            if (state.draft === prevState?.draft && 
                state.library === prevState?.library && 
                state.template === prevState?.template) {
                return;
            }
            
            clearTimeout(timeoutId);
            timeoutId = window.setTimeout(() => {
                console.log("Auto-saving to Google Drive...");
                pushData(false);
            }, 5000); // 5 second debounce
        });

        return () => {
            unsubscribe();
            clearTimeout(timeoutId);
        };
    }, [token, pushData]);

    return (
        <AuthContext.Provider value={{
            isLoggedIn: !!token || isGuest,
            isGuest,
            isSyncing,
            error,
            login,
            logout,
            continueAsGuest,
            pushData,
            pullData
        }}>
            {children}
        </AuthContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error("useAuth must be used within an AuthProvider");
    }
    return context;
}
