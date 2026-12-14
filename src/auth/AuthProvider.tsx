import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AppState, type AppStateStatus } from "react-native";

const BIOMETRIC_PREF_KEY = "swango.biometric_lock.enabled";
const NOTIF_PREF_KEY = "swango.notifications.enabled";
const PRIVACY_VEIL_KEY = "swango.privacy_veil.enabled";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  authLoading: boolean;
  biometricEnabled: boolean;
  isLocked: boolean;
  isAppBlurred: boolean;
  isPrivacyVeiled: boolean;
  notificationsEnabled: boolean;
  togglePrivacyVeil: () => void;
  setBiometricEnabled: (enabled: boolean) => Promise<boolean>;
  setNotificationsEnabled: (enabled: boolean) => Promise<void>;
  unlockWithBiometrics: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Local-Only Vault Security Provider (Zero Cloud Login / Zero OAuth).
 * Manages Face ID / Biometric Lock, App-Switcher Blur, Privacy Veil, and local notification reminders.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authLoading, setAuthLoading] = useState(true);
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [isAppBlurred, setIsAppBlurred] = useState(false);
  const [isPrivacyVeiled, setIsPrivacyVeiled] = useState(false);
  const [notificationsEnabled, setNotificationsEnabledState] = useState(true);
  const biometricEnabledRef = useRef(false);
  biometricEnabledRef.current = biometricEnabled;

  useEffect(() => {
    void Promise.all([
      SecureStore.getItemAsync(BIOMETRIC_PREF_KEY),
      SecureStore.getItemAsync(PRIVACY_VEIL_KEY),
      SecureStore.getItemAsync(NOTIF_PREF_KEY),
    ])
      .then(([bio, veil, notif]) => {
        const bioOn = bio === "1";
        setBiometricEnabledState(bioOn);
        if (bioOn) setIsLocked(true);
        setIsPrivacyVeiled(veil === "1");
        setNotificationsEnabledState(notif !== "0");
      })
      .finally(() => setAuthLoading(false));
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState: AppStateStatus) => {
      if (nextState === "inactive" || nextState === "background") {
        setIsAppBlurred(true);
        if (nextState === "background" && biometricEnabledRef.current) {
          setIsLocked(true);
        }
      } else if (nextState === "active") {
        setIsAppBlurred(false);
      }
    });
    return () => sub.remove();
  }, []);

  const togglePrivacyVeil = useCallback(() => {
    setIsPrivacyVeiled((prev) => {
      const next = !prev;
      void SecureStore.setItemAsync(PRIVACY_VEIL_KEY, next ? "1" : "0").catch(() => undefined);
      return next;
    });
  }, []);

  const setNotificationsEnabled = useCallback(async (enabled: boolean) => {
    setNotificationsEnabledState(enabled);
    await SecureStore.setItemAsync(NOTIF_PREF_KEY, enabled ? "1" : "0").catch(() => undefined);
  }, []);

  const unlockWithBiometrics = useCallback(async (): Promise<boolean> => {
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !enrolled) {
        setIsLocked(false);
        return true;
      }
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: "Unlock SwanGo Vault",
        cancelLabel: "Cancel",
        disableDeviceFallback: false,
      });
      if (res.success) {
        setIsLocked(false);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  const setBiometricEnabled = useCallback(
    async (enabled: boolean): Promise<boolean> => {
      if (enabled) {
        const hasHardware = await LocalAuthentication.hasHardwareAsync();
        const enrolled = await LocalAuthentication.isEnrolledAsync();
        if (!hasHardware || !enrolled) return false;
        const ok = await unlockWithBiometrics();
        if (!ok) return false;
      } else {
        setIsLocked(false);
      }
      setBiometricEnabledState(enabled);
      await SecureStore.setItemAsync(BIOMETRIC_PREF_KEY, enabled ? "1" : "0").catch(() => undefined);
      return true;
    },
    [unlockWithBiometrics]
  );

  return (
    <AuthContext.Provider
      value={{
        user: null,
        authLoading,
        biometricEnabled,
        isLocked,
        isAppBlurred,
        isPrivacyVeiled,
        notificationsEnabled,
        togglePrivacyVeil,
        setBiometricEnabled,
        setNotificationsEnabled,
        unlockWithBiometrics,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
