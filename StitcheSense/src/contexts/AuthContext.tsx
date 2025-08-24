import React, { createContext, useEffect } from "react";
import type { ReactNode } from "react";
import {
  useCurrentUser,
  useLogin,
  useRegister,
  useLogout,
  useUpdateProfile,
} from "../hooks/queries";
import type { User, UserLogin, UserCreate } from "../services/api";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (credentials: UserLogin) => Promise<void>;
  register: (userData: UserCreate) => Promise<void>;
  logout: () => void;
  updateUser: (userData: Partial<User>) => Promise<void>;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export { AuthContext };

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  // Use TanStack Query hooks
  const {
    data: user,
    isLoading: userLoading,
    error: userError,
  } = useCurrentUser();
  const loginMutation = useLogin();
  const registerMutation = useRegister();
  const logoutMutation = useLogout();
  const updateProfileMutation = useUpdateProfile();

  // Handle auth errors (token expiration, etc.)
  useEffect(() => {
    if (userError) {
      // Clear invalid token
      localStorage.removeItem("access_token");
      localStorage.removeItem("user");
    }
  }, [userError]);

  const login = async (credentials: UserLogin) => {
    try {
      await loginMutation.mutateAsync(credentials);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Login failed";
      throw new Error(message);
    }
  };

  const register = async (userData: UserCreate) => {
    try {
      await registerMutation.mutateAsync(userData);

      // Auto login after registration
      await login({
        email: userData.email,
        password: userData.password,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Registration failed";
      throw new Error(message);
    }
  };

  const logout = () => {
    logoutMutation.mutate();
    // Redirect to login page
    window.location.href = "/login";
  };

  const updateUser = async (userData: Partial<User>) => {
    try {
      await updateProfileMutation.mutateAsync(userData);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Update failed";
      throw new Error(message);
    }
  };

  const loading =
    userLoading ||
    loginMutation.isPending ||
    registerMutation.isPending ||
    logoutMutation.isPending ||
    updateProfileMutation.isPending;

  const value: AuthContextType = {
    user: user || null,
    loading,
    login,
    register,
    logout,
    updateUser,
    isAuthenticated: !!user,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
