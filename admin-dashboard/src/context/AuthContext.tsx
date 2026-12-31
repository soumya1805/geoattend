import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types';
import { getStoredToken, getStoredUser, clearStoredAuth, loginAdmin, registerCompanyAdmin } from '../services/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, pass: string) => Promise<void>;
  registerCompany: (payload: {
    company_name: string;
    name: string;
    email: string;
    password: string;
    confirm_password: string;
    phone?: string;
  }) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  isLoading: true,
  login: async () => {},
  registerCompany: async () => {},
  logout: () => {},
  isAuthenticated: false,
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const savedToken = getStoredToken();
    const savedUser = getStoredUser();
    if (savedToken && savedUser && savedUser.role === 'ADMIN') {
      setToken(savedToken);
      setUser(savedUser);
    } else {
      clearStoredAuth();
    }
    setIsLoading(false);
  }, []);

  const login = async (email: string, pass: string) => {
    const res = await loginAdmin(email, pass);
    setUser(res.user);
    setToken(res.access_token);
  };

  const registerCompany = async (payload: {
    company_name: string;
    name: string;
    email: string;
    password: string;
    confirm_password: string;
    phone?: string;
  }) => {
    const res = await registerCompanyAdmin(payload);
    setUser(res.user);
    setToken(res.access_token);
  };

  const logout = () => {
    clearStoredAuth();
    setUser(null);
    setToken(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        registerCompany,
        logout,
        isAuthenticated: !!token && !!user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
