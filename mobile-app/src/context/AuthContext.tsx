import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, AuthResponse } from '../types';
import { secureStorage } from '../services/storage';
import { authService } from '../services/auth';
import { STORAGE_KEYS } from '../constants/config';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthResponse>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    confirm_password: string;
    consent_privacy_policy: boolean;
  }) => Promise<void>;
  registerCompany: (payload: {
    company_name: string;
    name: string;
    email: string;
    password: string;
    confirm_password: string;
  }) => Promise<AuthResponse>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    async function loadStoredAuth() {
      try {
        const storedToken = await secureStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
        if (storedToken) {
          setToken(storedToken);
          const profile = await authService.getMe();
          setUser(profile);
          await secureStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(profile));
        }
      } catch {
        await secureStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
        await secureStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
        await secureStorage.removeItem(STORAGE_KEYS.USER_DATA);
        setToken(null);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    }

    loadStoredAuth();
  }, []);

  const handleAuthSuccess = async (authRes: AuthResponse) => {
    setToken(authRes.access_token);
    setUser(authRes.user);
    await secureStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, authRes.access_token);
    if (authRes.refresh_token) {
      await secureStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, authRes.refresh_token);
    }
    await secureStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(authRes.user));
  };

  const login = async (email: string, password: string) => {
    const authRes = await authService.login({ email, password });
    await handleAuthSuccess(authRes);
    return authRes;
  };

  const register = async (payload: {
    name: string;
    email: string;
    password: string;
    confirm_password: string;
    consent_privacy_policy: boolean;
  }) => {
    const authRes = await authService.register(payload);
    await handleAuthSuccess(authRes);
  };

  const registerCompany = async (payload: {
    company_name: string;
    name: string;
    email: string;
    password: string;
    confirm_password: string;
  }) => {
    const authRes = await authService.registerCompany(payload);
    await handleAuthSuccess(authRes);
    return authRes;
  };

  const logout = async () => {
    try {
      await authService.logoutServer();
    } catch {
      // Always clear local session even if server logout fails
    }
    await secureStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
    await secureStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
    await secureStorage.removeItem(STORAGE_KEYS.USER_DATA);
    setToken(null);
    setUser(null);
  };

  const refreshUser = async () => {
    try {
      const profile = await authService.getMe();
      setUser(profile);
      await secureStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(profile));
    } catch {
      await logout();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        register,
        registerCompany,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
