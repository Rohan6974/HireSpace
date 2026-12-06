import { StreamVideoClient } from "@stream-io/video-react-sdk";

const apiKey = import.meta.env.VITE_STREAM_API_KEY;

let client = null;
let pendingDisconnect = null;

export const initializeStreamClient = async (user, token) => {
  // Wait for any in-flight disconnect to finish before creating or reusing a client
  if (pendingDisconnect) {
    await pendingDisconnect;
  }

  // if client exists with same user instead of creating again return it
  if (client && client?.user?.id === user.id) return client;

  if (client) {
    await disconnectStreamClient();
  }

  if (!apiKey) throw new Error("Stream API key is not provided.");

  client = new StreamVideoClient({
    apiKey,
    user,
    token,
  });

  return client;
};

export const disconnectStreamClient = async () => {
  if (pendingDisconnect) {
    await pendingDisconnect;
    return;
  }

  if (client) {
    const activeClient = client;
    client = null;
    pendingDisconnect = (async () => {
      try {
        await activeClient.disconnectUser();
      } catch (error) {
        console.error("Error disconnecting Stream client:", error);
      } finally {
        pendingDisconnect = null;
      }
    })();
    await pendingDisconnect;
  }
};
