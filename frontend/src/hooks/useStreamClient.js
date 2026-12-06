import { useState, useEffect, useCallback } from "react";
import { StreamChat } from "stream-chat";
import toast from "react-hot-toast";
import { initializeStreamClient, disconnectStreamClient } from "../lib/stream";
import { sessionApi } from "../api/sessions";

function useStreamClient(session, loadingSession, isHost, isParticipant, joinError = null) {
  const [streamClient, setStreamClient] = useState(null);
  const [call, setCall] = useState(null);
  const [chatClient, setChatClient] = useState(null);
  const [channel, setChannel] = useState(null);
  const [isInitializingCall, setIsInitializingCall] = useState(true);
  const [callError, setCallError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  const retryCall = useCallback(() => {
    setRetryCount((c) => c + 1);
  }, []);

  const callId = session?.callId;
  const sessionStatus = session?.status;

  useEffect(() => {
    if (loadingSession) return;

    if (!callId || sessionStatus === "completed") {
      setIsInitializingCall(false);
      return;
    }

    if (!isHost && !isParticipant) {
      if (joinError) {
        setIsInitializingCall(false);
      }
      return;
    }

    let isCancelled = false;
    let videoCall = null;
    let chatClientInstance = null;

    const initCall = async () => {
      setIsInitializingCall(true);
      setCallError(null);

      try {
        const { token, userId, userName, userImage } = await sessionApi.getStreamToken();
        if (isCancelled) return;

        const client = await initializeStreamClient(
          {
            id: userId,
            name: userName,
            image: userImage,
          },
          token
        );

        if (isCancelled) {
          await disconnectStreamClient();
          return;
        }

        videoCall = client.call("default", callId);
        await videoCall.join({ create: true });

        if (isCancelled) {
          await videoCall.leave().catch(() => {});
          await disconnectStreamClient();
          return;
        }

        setStreamClient(client);
        setCall(videoCall);

        // Initialize Stream Chat separately so a chat hiccup doesn't block the video call
        try {
          const apiKey = import.meta.env.VITE_STREAM_API_KEY;
          chatClientInstance = StreamChat.getInstance(apiKey);

          if (chatClientInstance.userID && chatClientInstance.userID !== userId) {
            await chatClientInstance.disconnectUser();
          }

          if (!chatClientInstance.userID) {
            await chatClientInstance.connectUser(
              {
                id: userId,
                name: userName,
                image: userImage,
              },
              token
            );
          }

          if (isCancelled) {
            await chatClientInstance.disconnectUser().catch(() => {});
            return;
          }

          setChatClient(chatClientInstance);

          const chatChannel = chatClientInstance.channel("messaging", callId);
          await chatChannel.watch();

          if (!isCancelled) {
            setChannel(chatChannel);
          }
        } catch (chatError) {
          console.warn("Stream chat initialization warning:", chatError);
        }
      } catch (error) {
        if (!isCancelled) {
          const message = error?.message || "Failed to join video call";
          setCallError(message);
          toast.error("Failed to join video call");
          console.error("Error init call", error);
        }
      } finally {
        if (!isCancelled) {
          setIsInitializingCall(false);
        }
      }
    };

    initCall();

    return () => {
      isCancelled = true;
      setCall(null);
      setStreamClient(null);
      setChatClient(null);
      setChannel(null);

      (async () => {
        try {
          if (videoCall) await videoCall.leave().catch(() => {});
          if (chatClientInstance?.userID) {
            await chatClientInstance.disconnectUser().catch(() => {});
          }
          await disconnectStreamClient();
        } catch (error) {
          console.error("Cleanup error:", error);
        }
      })();
    };
  }, [callId, sessionStatus, loadingSession, isHost, isParticipant, joinError, retryCount]);

  return {
    streamClient,
    call,
    chatClient,
    channel,
    isInitializingCall,
    callError,
    retryCall,
  };
}

export default useStreamClient;
