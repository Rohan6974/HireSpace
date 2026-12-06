import axiosInstance from "../lib/axios";

export const sessionApi = {
  createSession: async (data) => {
    const response = await axiosInstance.post("/sessions", data);
    return response.data;
  },

  getActiveSessions: async () => {
    const response = await axiosInstance.get("/sessions/active");
    return response.data;
  },
  getMyRecentSessions: async () => {
    const response = await axiosInstance.get("/sessions/my-recent");
    return response.data;
  },

  getSessionById: async (id) => {
    const response = await axiosInstance.get(`/sessions/${id}`);
    return response.data;
  },

  joinSession: async (id) => {
    const response = await axiosInstance.post(`/sessions/${id}/join`);
    return response.data;
  },
  endSession: async (id) => {
    const response = await axiosInstance.post(`/sessions/${id}/end`);
    return response.data;
  },
  getStreamToken: async () => {
    const response = await axiosInstance.get(`/chat/token`);
    return response.data;
  },

  searchUsers: async (search = "") => {
    const response = await axiosInstance.get(`/sessions/users`, {
      params: { search },
    });
    return response.data;
  },

  addParticipant: async ({ id, userId, email }) => {
    const response = await axiosInstance.post(`/sessions/${id}/participants`, {
      userId,
      email,
    });
    return response.data;
  },

  removeParticipant: async ({ id, participantId }) => {
    const response = await axiosInstance.delete(`/sessions/${id}/participants/${participantId}`);
    return response.data;
  },

  removeInvite: async ({ id, email }) => {
    const response = await axiosInstance.delete(`/sessions/${id}/invites`, {
      data: { email },
    });
    return response.data;
  },
};
