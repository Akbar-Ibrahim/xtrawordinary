import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import { apiRequest } from "@/lib/queryClient";
import { resolveAuthStatus, type AuthStatus } from "@/lib/auth-state";
import type { AuthenticatedUser } from "@shared/schema";

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error) || !error.message) return fallback;
  const message = error.message.replace(/^\d{3}:\s*/, "");
  try {
    const payload = JSON.parse(message);
    return payload.error || payload.message || fallback;
  } catch {
    return message;
  }
}

interface AuthContextType {
  user: AuthenticatedUser | null;
  isLoading: boolean;
  status: AuthStatus;
  isAuthenticated: boolean;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<{ error?: string }>;
  register: (username: string, email: string, password: string) => Promise<{
    error?: string;
    message?: string;
    email?: string;
    verificationEmailSent?: boolean;
  }>;
  resendVerificationEmail: (email: string) => Promise<{ error?: string; message?: string }>;
  logout: () => Promise<void>;
  loginWithGoogle: () => void;
  refreshUser: () => Promise<void>;
  openAuthModal: () => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const openAuthModal = useCallback(() => setAuthModalOpen(true), []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { credentials: "include" });
      const data = await res.json();
      setUser(data.user || null);
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string, rememberMe?: boolean) => {
    try {
      const res = await apiRequest("POST", "/api/auth/login", { email, password, rememberMe: !!rememberMe });
      const data = await res.json();
      setUser(data.user);
      return {};
    } catch (err: any) {
      const message = getApiErrorMessage(err, "Login failed");
      return { error: message };
    }
  }, []);

  const register = useCallback(async (username: string, email: string, password: string) => {
    try {
      const res = await apiRequest("POST", "/api/auth/register", { username, email, password });
      const data = await res.json();
      return {
        message: data.message,
        email: data.email,
        verificationEmailSent: data.verificationEmailSent === true,
      };
    } catch (err: any) {
      const message = getApiErrorMessage(err, "Registration failed");
      return { error: message };
    }
  }, []);

  const resendVerificationEmail = useCallback(async (email: string) => {
    try {
      const res = await apiRequest("POST", "/api/auth/resend-verification", { email });
      const data = await res.json();
      return { message: data.message };
    } catch (err: any) {
      return { error: getApiErrorMessage(err, "We couldn't resend the verification email.") };
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest("POST", "/api/auth/logout");
    } catch {}
    setUser(null);
  }, []);

  const loginWithGoogle = useCallback(() => {
    window.location.href = "/api/auth/google";
  }, []);

  const status = resolveAuthStatus(user, isLoading);

  useEffect(() => {
    if (status !== "authenticated") return;

    const sendHeartbeat = () => {
      if (document.visibilityState !== "visible") return;
      void fetch("/api/auth/heartbeat", {
        method: "POST",
        credentials: "include",
      }).catch(() => undefined);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") sendHeartbeat();
    };

    sendHeartbeat();
    const intervalId = window.setInterval(sendHeartbeat, 30_000);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [status]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        status,
        isAuthenticated: status === "authenticated",
        login,
        register,
        resendVerificationEmail,
        logout,
        loginWithGoogle,
        refreshUser,
        openAuthModal,
        authModalOpen,
        setAuthModalOpen,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
