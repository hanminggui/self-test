import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import type { User } from "../../storage/user";
import type { CognitiveIdentityRecord } from "../../backend/models";
import { getLastCompletedSession, clearLastCompletedSession } from "../utils/sessionRoute";

export interface EnabledProviders {
  github: boolean;
  linuxdo: boolean;
  google: boolean;
}

export interface EquipIdentityResult {
  success: boolean;
  equipped_identity_id: string | null;
  equipped_identity: CognitiveIdentityRecord | null;
  error?: string;
}

export interface UserContextType {
  user: User | null;
  equippedIdentity: CognitiveIdentityRecord | null;
  loading: boolean;
  enabledProviders: EnabledProviders;
  hasAnyProvider: boolean;
  login: (provider: "github" | "linuxdo" | "google") => void;
  devLogin: () => Promise<void>;
  logout: () => Promise<void>;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  isAuthModalOpen: boolean;
  refreshUser: () => Promise<void>;
  equipIdentity: (sessionId: string | null) => Promise<EquipIdentityResult>;
  refreshProviders: () => Promise<void>;
  sessionSyncVersion: number;
  notifySessionChanged: () => void;
}

export const UserContext = createContext<UserContextType | null>(null);

export const UserProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [equippedIdentity, setEquippedIdentity] = useState<CognitiveIdentityRecord | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [sessionSyncVersion, setSessionSyncVersion] = useState<number>(0);
  const [enabledProviders, setEnabledProviders] = useState<EnabledProviders>({
    github: true,
    linuxdo: true,
    google: true,
  });

  const notifySessionChanged = useCallback(() => {
    setSessionSyncVersion((v) => v + 1);
  }, []);

  // Automatically claim local unclaimed guest session when user logs in on this device
  const claimLocalUnclaimedSession = useCallback(async (loggedInUser: User) => {
    if (!loggedInUser) return;
    const localRecord = getLastCompletedSession();
    if (!localRecord?.sessionId) return;

    try {
      const res = await fetch("/api/sessions/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ session_id: localRecord.sessionId }),
      });
      if (res.ok) {
        clearLastCompletedSession();
        setSessionSyncVersion((v) => v + 1);
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("metacognitive:session-claimed", {
              detail: { sessionId: localRecord.sessionId },
            })
          );
        }
      }
    } catch {
      // Keep in localStorage to retry on next load if network failed
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", {
        headers: { Accept: "application/json" },
      });
      if (res.ok) {
        const data = await res.json();
        const resolvedUser: User | null = data.user || null;
        setUser(resolvedUser);
        setEquippedIdentity(data.equipped_identity || null);
        if (resolvedUser) {
          await claimLocalUnclaimedSession(resolvedUser);
        }
      } else {
        setUser(null);
        setEquippedIdentity(null);
      }
    } catch {
      setUser(null);
      setEquippedIdentity(null);
    } finally {
      setLoading(false);
    }
  }, [claimLocalUnclaimedSession]);

  const equipIdentity = useCallback(
    async (sessionId: string | null): Promise<EquipIdentityResult> => {
      try {
        const res = await fetch("/api/me/identity/equip", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ session_id: sessionId }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return {
            success: false,
            equipped_identity_id: equippedIdentity?.session_id ?? null,
            equipped_identity: equippedIdentity,
            error: data?.error || `HTTP ${res.status}`,
          };
        }

        const nextId: string | null = data.equipped_identity_id ?? null;
        const nextIdentity: CognitiveIdentityRecord | null = data.equipped_identity ?? null;
        setEquippedIdentity(nextIdentity);
        setUser((prev) =>
          prev
            ? {
                ...prev,
                metadata: {
                  ...(prev.metadata || {}),
                  equipped_identity_id: nextId,
                },
              }
            : prev
        );

        return {
          success: true,
          equipped_identity_id: nextId,
          equipped_identity: nextIdentity,
        };
      } catch (err: any) {
        return {
          success: false,
          equipped_identity_id: equippedIdentity?.session_id ?? null,
          equipped_identity: equippedIdentity,
          error: err?.message || "Network error",
        };
      }
    },
    [equippedIdentity]
  );

  const refreshProviders = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/providers", {
        headers: { Accept: "application/json" },
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.providers) {
          setEnabledProviders({
            github: Boolean(data.providers.github),
            linuxdo: Boolean(data.providers.linuxdo),
            google: Boolean(data.providers.google),
          });
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    refreshUser();
    refreshProviders();
  }, [refreshUser, refreshProviders]);

  const hasAnyProvider = enabledProviders.github || enabledProviders.linuxdo || enabledProviders.google;

  const login = useCallback((provider: "github" | "linuxdo" | "google") => {
    window.location.href = `/api/auth/${provider}`;
  }, []);

  const devLogin = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/dev-login", { method: "POST" });
      if (res.ok) {
        await refreshUser();
      }
    } catch {}
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    setUser(null);
    setEquippedIdentity(null);
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", "/");
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  }, []);

  const openAuthModal = useCallback(() => setIsAuthModalOpen(true), []);
  const closeAuthModal = useCallback(() => setIsAuthModalOpen(false), []);

  return (
    <UserContext.Provider
      value={{
        user,
        equippedIdentity,
        loading,
        enabledProviders,
        hasAnyProvider,
        login,
        devLogin,
        logout,
        openAuthModal,
        closeAuthModal,
        isAuthModalOpen,
        refreshUser,
        equipIdentity,
        refreshProviders,
        sessionSyncVersion,
        notifySessionChanged,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};

export function useUser(): UserContextType {
  const ctx = useContext(UserContext);
  if (!ctx) {
    return {
      user: null,
      equippedIdentity: null,
      loading: false,
      enabledProviders: { github: true, linuxdo: true, google: true },
      hasAnyProvider: true,
      login: () => {},
      devLogin: async () => {},
      logout: async () => {},
      openAuthModal: () => {},
      closeAuthModal: () => {},
      isAuthModalOpen: false,
      refreshUser: async () => {},
      equipIdentity: async () => ({
        success: false,
        equipped_identity_id: null,
        equipped_identity: null,
      }),
      refreshProviders: async () => {},
      sessionSyncVersion: 0,
      notifySessionChanged: () => {},
    };
  }
  return ctx;
}
