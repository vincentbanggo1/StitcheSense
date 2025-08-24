import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiService } from "../../services/api";
import type { User, UserLogin, UserCreate } from "../../services/api";

// Query Keys
export const authKeys = {
  all: ["auth"] as const,
  user: () => [...authKeys.all, "user"] as const,
  currentUser: () => [...authKeys.user(), "current"] as const,
};

// Get current user query
export const useCurrentUser = () => {
  return useQuery({
    queryKey: authKeys.currentUser(),
    queryFn: () => apiService.getCurrentUser(),
    enabled: !!localStorage.getItem("access_token"),
    staleTime: 5 * 60 * 1000, // 5 minutes
    retry: (failureCount, error) => {
      // Don't retry on 401 errors (unauthorized)
      if (error && typeof error === "object" && "response" in error) {
        const status = (error as { response?: { status?: number } }).response
          ?.status;
        if (status === 401) {
          return false;
        }
      }
      return failureCount < 2;
    },
  });
};

// Login mutation
export const useLogin = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (credentials: UserLogin) => apiService.login(credentials),
    onSuccess: (data) => {
      // Store the user data in cache
      queryClient.setQueryData(authKeys.currentUser(), data.user);
      // Invalidate and refetch any auth-related queries
      queryClient.invalidateQueries({ queryKey: authKeys.all });
    },
    onError: () => {
      // Clear any stale auth data on login error
      queryClient.removeQueries({ queryKey: authKeys.all });
    },
  });
};

// Register mutation
export const useRegister = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userData: UserCreate) => apiService.register(userData),
    onSuccess: () => {
      // Invalidate auth queries after successful registration
      queryClient.invalidateQueries({ queryKey: authKeys.all });
    },
  });
};

// Update profile mutation
export const useUpdateProfile = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userData: Partial<User>) => apiService.updateProfile(userData),
    onSuccess: (updatedUser) => {
      // Update the user data in cache
      queryClient.setQueryData(authKeys.currentUser(), updatedUser);
      // Update localStorage as well
      localStorage.setItem("user", JSON.stringify(updatedUser));
    },
  });
};

// Logout mutation
export const useLogout = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => apiService.logout(),
    onSuccess: () => {
      // Clear all cached data
      queryClient.clear();
      // Redirect will be handled by the component
    },
  });
};
