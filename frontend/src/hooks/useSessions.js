import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { sessionApi } from "../api/sessions";

export const useCreateSession = () => {
  const queryClient = useQueryClient();

  const result = useMutation({
    mutationKey: ["createSession"],
    mutationFn: sessionApi.createSession,
    onSuccess: () => {
      toast.success("Session created successfully!");
      queryClient.invalidateQueries({ queryKey: ["activeSessions"] });
    },
    onError: (error) => toast.error(error.response?.data?.message || "Failed to create room"),
  });

  return result;
};

export const useActiveSessions = () => {
  const result = useQuery({
    queryKey: ["activeSessions"],
    queryFn: sessionApi.getActiveSessions,
  });

  return result;
};

export const useMyRecentSessions = () => {
  const result = useQuery({
    queryKey: ["myRecentSessions"],
    queryFn: sessionApi.getMyRecentSessions,
  });

  return result;
};

export const useSessionById = (id) => {
  const result = useQuery({
    queryKey: ["session", id],
    queryFn: () => sessionApi.getSessionById(id),
    enabled: !!id,
    refetchInterval: 5000, // refetch every 5 seconds to detect session status changes
  });

  return result;
};

export const useJoinSession = () => {
  const queryClient = useQueryClient();

  const result = useMutation({
    mutationKey: ["joinSession"],
    mutationFn: sessionApi.joinSession,
    onSuccess: (data, id) => {
      toast.success("Joined session successfully!");
      if (data?.session) {
        queryClient.setQueryData(["session", id], data);
      }
      queryClient.invalidateQueries({ queryKey: ["activeSessions"] });
    },
    onError: (error) => toast.error(error.response?.data?.message || "Failed to join session"),
  });

  return result;
};

export const useEndSession = () => {
  const queryClient = useQueryClient();

  const result = useMutation({
    mutationKey: ["endSession"],
    mutationFn: sessionApi.endSession,
    onSuccess: () => {
      toast.success("Session ended successfully!");
      queryClient.invalidateQueries({ queryKey: ["activeSessions"] });
      queryClient.invalidateQueries({ queryKey: ["myRecentSessions"] });
    },
    onError: (error) => toast.error(error.response?.data?.message || "Failed to end session"),
  });

  return result;
};

export const useSearchUsers = (search, enabled = true) => {
  return useQuery({
    queryKey: ["searchUsers", search],
    queryFn: () => sessionApi.searchUsers(search),
    enabled,
  });
};

export const useAddParticipant = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ["addParticipant"],
    mutationFn: sessionApi.addParticipant,
    onSuccess: (data, variables) => {
      toast.success(data?.message || "Participant added!");
      if (data?.session) {
        queryClient.setQueryData(["session", variables.id], { session: data.session });
      }
      queryClient.invalidateQueries({ queryKey: ["session", variables.id] });
      queryClient.invalidateQueries({ queryKey: ["activeSessions"] });
    },
    onError: (error) => toast.error(error.response?.data?.message || "Failed to add participant"),
  });
};

export const useRemoveParticipant = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ["removeParticipant"],
    mutationFn: sessionApi.removeParticipant,
    onSuccess: (data, variables) => {
      toast.success(data?.message || "Participant removed");
      if (data?.session) {
        queryClient.setQueryData(["session", variables.id], { session: data.session });
      }
      queryClient.invalidateQueries({ queryKey: ["session", variables.id] });
      queryClient.invalidateQueries({ queryKey: ["activeSessions"] });
    },
    onError: (error) => toast.error(error.response?.data?.message || "Failed to remove participant"),
  });
};

export const useRemoveInvite = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ["removeInvite"],
    mutationFn: sessionApi.removeInvite,
    onSuccess: (data, variables) => {
      toast.success(data?.message || "Invite removed");
      if (data?.session) {
        queryClient.setQueryData(["session", variables.id], { session: data.session });
      }
      queryClient.invalidateQueries({ queryKey: ["session", variables.id] });
    },
    onError: (error) => toast.error(error.response?.data?.message || "Failed to remove invite"),
  });
};
