import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiService } from "../../services/api";
import type { User } from "../../services/api";

// Query Keys
export const adminKeys = {
  all: ["admin"] as const,
  dashboard: () => [...adminKeys.all, "dashboard"] as const,
  users: () => [...adminKeys.all, "users"] as const,
  usersList: (filters: Record<string, unknown>) =>
    [...adminKeys.users(), { filters }] as const,
};

// Admin Dashboard Query
export const useAdminDashboard = () => {
  return useQuery({
    queryKey: adminKeys.dashboard(),
    queryFn: () => apiService.getAdminDashboard(),
    staleTime: 2 * 60 * 1000, // 2 minutes for admin data
  });
};

// Admin Users Query
export const useAdminUsers = (skip = 0, limit = 50) => {
  return useQuery({
    queryKey: adminKeys.usersList({ skip, limit }),
    queryFn: () => apiService.getAllUsersAdmin(skip, limit),
    staleTime: 2 * 60 * 1000, // 2 minutes for admin data
  });
};

// Admin User Mutations
export const useUpdateUserAdmin = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      email,
      userData,
    }: {
      email: string;
      userData: Partial<User>;
    }) => apiService.updateUserAdmin(email, userData),
    onSuccess: () => {
      // Invalidate users list and dashboard
      queryClient.invalidateQueries({ queryKey: adminKeys.users() });
      queryClient.invalidateQueries({ queryKey: adminKeys.dashboard() });
    },
  });
};

export const useDeleteUserAdmin = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (email: string) => apiService.deleteUserAdmin(email),
    onSuccess: () => {
      // Invalidate users list and dashboard
      queryClient.invalidateQueries({ queryKey: adminKeys.users() });
      queryClient.invalidateQueries({ queryKey: adminKeys.dashboard() });
    },
  });
};
