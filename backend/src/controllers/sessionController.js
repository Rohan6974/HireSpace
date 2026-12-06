import { chatClient, streamClient, upsertStreamUser } from "../lib/stream.js";
import Session from "../models/Session.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";

const USER_FIELDS = "name profileImage email clerkId role";

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function populateSession(sessionDoc) {
  return sessionDoc.populate([
    { path: "host", select: USER_FIELDS },
    { path: "participant", select: USER_FIELDS },
    { path: "participants", select: USER_FIELDS },
  ]);
}

async function createInviteNotification({ sender, recipientId = null, recipientEmail = "", session }) {
  try {
    const normalizedEmail = (recipientEmail || "").toLowerCase().trim();
    const filter = recipientId
      ? { session: session._id, recipient: recipientId, type: "interview_invite" }
      : { session: session._id, recipientEmail: normalizedEmail, type: "interview_invite" };

    const title = "Interview Invitation";
    const message = `${sender.name} invited you to join the "${session.problem}" (${session.difficulty}) interview.`;

    await Notification.findOneAndUpdate(
      filter,
      {
        $set: {
          recipient: recipientId,
          recipientEmail: normalizedEmail,
          sender: sender._id,
          session: session._id,
          type: "interview_invite",
          title,
          message,
          isRead: false,
        },
      },
      { upsert: true, new: true }
    );
  } catch (err) {
    console.warn("Warning creating interview invite notification:", err.message);
  }
}

async function syncUserToStreamSession(callId, user) {
  await upsertStreamUser({
    id: user.clerkId,
    name: user.name,
    image: user.profileImage || "",
  });

  // Add user to Stream Video call members
  try {
    const call = streamClient.video.call("default", callId);
    await call.updateCallMembers({
      update_members: [{ user_id: user.clerkId }],
    });
  } catch (videoErr) {
    console.warn("Warning updating Stream video call members:", videoErr.message);
  }

  // Add user to Stream Chat channel
  try {
    const channel = chatClient.channel("messaging", callId);
    await channel.addMembers([user.clerkId]);
  } catch (chatErr) {
    console.warn("Warning adding member to Stream chat channel:", chatErr.message);
  }
}

export async function createSession(req, res) {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Only admins can create interview sessions" });
    }

    const { problem, difficulty, participantEmails = [], participantIds = [] } = req.body;
    const userId = req.user._id;
    const clerkId = req.user.clerkId;

    if (!problem || !difficulty) {
      return res.status(400).json({ message: "Problem and difficulty are required" });
    }

    // Ensure host exists in Stream Chat & Video
    await upsertStreamUser({
      id: clerkId,
      name: req.user.name,
      image: req.user.profileImage || "",
    });

    // Resolve any pre-added participants by ID or email
    const hostEmail = (req.user.email || "").toLowerCase().trim();
    const normalizedEmails = [
      ...new Set(
        (Array.isArray(participantEmails) ? participantEmails : [])
          .map((e) => String(e).toLowerCase().trim())
          .filter((e) => e && e !== hostEmail)
      ),
    ];

    const matchedUsersMap = new Map();

    if (Array.isArray(participantIds) && participantIds.length > 0) {
      const usersById = await User.find({
        _id: { $in: participantIds.filter((pid) => pid.toString() !== userId.toString()) },
      });
      usersById.forEach((u) => matchedUsersMap.set(u._id.toString(), u));
    }

    if (normalizedEmails.length > 0) {
      const emailRegexes = normalizedEmails.map((e) => new RegExp(`^${escapeRegex(e)}$`, "i"));
      const usersByEmail = await User.find({
        email: { $in: emailRegexes },
        _id: { $ne: userId },
      });
      usersByEmail.forEach((u) => matchedUsersMap.set(u._id.toString(), u));
    }

    const matchedUsers = Array.from(matchedUsersMap.values());
    const matchedEmailSet = new Set(matchedUsers.map((u) => u.email.toLowerCase().trim()));
    const pendingInvitedEmails = normalizedEmails.filter((e) => !matchedEmailSet.has(e));

    // Upsert matched participants to Stream before creating call/channel
    await Promise.all(
      matchedUsers.map((u) =>
        upsertStreamUser({
          id: u.clerkId,
          name: u.name,
          image: u.profileImage || "",
        })
      )
    );

    // generate a unique call id for stream video
    const callId = `session_${Date.now()}_${Math.random().toString(36).substring(7)}`;

    const participantObjectIds = matchedUsers.map((u) => u._id);

    // create session in db
    const session = await Session.create({
      problem,
      difficulty,
      host: userId,
      participant: participantObjectIds[0] || null,
      participants: participantObjectIds,
      invitedEmails: pendingInvitedEmails,
      callId,
    });

    // create stream video call
    await streamClient.video.call("default", callId).getOrCreate({
      data: {
        created_by_id: clerkId,
        members: [
          { user_id: clerkId, role: "admin" },
          ...matchedUsers.map((u) => ({ user_id: u.clerkId })),
        ],
        custom: { problem, difficulty, sessionId: session._id.toString() },
      },
    });

    // chat messaging
    const channel = chatClient.channel("messaging", callId, {
      name: `${problem} Session`,
      created_by_id: clerkId,
      members: [clerkId, ...matchedUsers.map((u) => u.clerkId)],
    });

    await channel.create();

    // Send interview invite notifications to pre-added participants & emails
    await Promise.all([
      ...matchedUsers.map((u) =>
        createInviteNotification({
          sender: req.user,
          recipientId: u._id,
          recipientEmail: u.email,
          session,
        })
      ),
      ...pendingInvitedEmails.map((email) =>
        createInviteNotification({
          sender: req.user,
          recipientId: null,
          recipientEmail: email,
          session,
        })
      ),
    ]);

    await populateSession(session);

    res.status(201).json({ session });
  } catch (error) {
    console.log("Error in createSession controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function getActiveSessions(req, res) {
  try {
    const userId = req.user._id;
    const userEmail = (req.user.email || "").toLowerCase().trim();

    const filter =
      req.user.role === "admin"
        ? { status: "active", host: userId }
        : {
            status: "active",
            $or: [
              { participant: userId },
              { participants: userId },
              ...(userEmail ? [{ invitedEmails: userEmail }] : []),
            ],
          };

    const sessions = await Session.find(filter)
      .populate("host", USER_FIELDS)
      .populate("participant", USER_FIELDS)
      .populate("participants", USER_FIELDS)
      .sort({ createdAt: -1 })
      .limit(20);

    res.status(200).json({ sessions });
  } catch (error) {
    console.log("Error in getActiveSessions controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function getMyRecentSessions(req, res) {
  try {
    const userId = req.user._id;

    // get sessions where user is either host or participant
    const sessions = await Session.find({
      status: "completed",
      $or: [{ host: userId }, { participant: userId }, { participants: userId }],
    })
      .populate("host", USER_FIELDS)
      .populate("participant", USER_FIELDS)
      .populate("participants", USER_FIELDS)
      .sort({ createdAt: -1 })
      .limit(20);

    res.status(200).json({ sessions });
  } catch (error) {
    console.log("Error in getMyRecentSessions controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function getSessionById(req, res) {
  try {
    const { id } = req.params;

    const session = await Session.findById(id)
      .populate("host", USER_FIELDS)
      .populate("participant", USER_FIELDS)
      .populate("participants", USER_FIELDS);

    if (!session) return res.status(404).json({ message: "Session not found" });

    res.status(200).json({ session });
  } catch (error) {
    console.log("Error in getSessionById controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function joinSession(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    const userEmail = (req.user.email || "").toLowerCase().trim();

    const session = await Session.findById(id);

    if (!session) return res.status(404).json({ message: "Session not found" });

    if (session.status !== "active") {
      return res.status(400).json({ message: "Cannot join a completed session" });
    }

    if (session.host.toString() === userId.toString()) {
      return res.status(400).json({ message: "Host cannot join their own session as participant" });
    }

    const alreadyParticipant =
      session.participant?.toString() === userId.toString() ||
      session.participants.some((p) => p.toString() === userId.toString());

    if (alreadyParticipant) {
      await syncUserToStreamSession(session.callId, req.user);
      await Notification.updateMany(
        { session: session._id, recipient: userId, type: "interview_invite" },
        { $set: { isRead: true } }
      );
      await populateSession(session);
      return res.status(200).json({ session });
    }

    const isInvited = session.invitedEmails.includes(userEmail);
    const hasExistingParticipant = Boolean(session.participant) || session.participants.length > 0;

    // Allow joining if room has no participant yet OR the user was explicitly invited by email
    if (hasExistingParticipant && !isInvited) {
      return res.status(409).json({ message: "Session is full" });
    }

    if (!session.participants.some((p) => p.toString() === userId.toString())) {
      session.participants.push(userId);
    }
    if (!session.participant) {
      session.participant = userId;
    }
    if (isInvited) {
      session.invitedEmails = session.invitedEmails.filter((e) => e !== userEmail);
    }

    await session.save();

    await syncUserToStreamSession(session.callId, req.user);
    await Notification.updateMany(
      { session: session._id, recipient: userId, type: "interview_invite" },
      { $set: { isRead: true } }
    );
    await populateSession(session);

    res.status(200).json({ session });
  } catch (error) {
    console.log("Error in joinSession controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function searchUsers(req, res) {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Only admins can search participants" });
    }

    const search = String(req.query.search || "").trim();
    const query = {
      _id: { $ne: req.user._id },
      role: { $ne: "admin" },
    };

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      query.$or = [{ name: regex }, { email: regex }];
    }

    const users = await User.find(query).select(USER_FIELDS).sort({ name: 1 }).limit(20);

    res.status(200).json({ users });
  } catch (error) {
    console.log("Error in searchUsers controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function addParticipant(req, res) {
  try {
    const { id } = req.params;
    const { userId: targetUserId, email } = req.body;
    const hostId = req.user._id;

    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Only the admin can add participants" });
    }

    const session = await Session.findById(id);
    if (!session) return res.status(404).json({ message: "Session not found" });

    if (session.host.toString() !== hostId.toString()) {
      return res
        .status(403)
        .json({ message: "Only the meeting creator can add participants" });
    }

    if (session.status !== "active") {
      return res.status(400).json({ message: "Cannot add participants to a completed session" });
    }

    let targetUser = null;
    const normalizedEmail = email ? String(email).toLowerCase().trim() : "";

    if (targetUserId) {
      targetUser = await User.findById(targetUserId);
      if (!targetUser) return res.status(404).json({ message: "User not found" });
    } else if (normalizedEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(normalizedEmail)) {
        return res.status(400).json({ message: "Please provide a valid email address" });
      }
      targetUser = await User.findOne({
        email: new RegExp(`^${escapeRegex(normalizedEmail)}$`, "i"),
      });
    } else {
      return res.status(400).json({ message: "User ID or email is required" });
    }

    if (targetUser) {
      if (targetUser._id.toString() === hostId.toString()) {
        return res.status(400).json({ message: "Host is already in the session" });
      }

      const alreadyAdded =
        session.participant?.toString() === targetUser._id.toString() ||
        session.participants.some((p) => p.toString() === targetUser._id.toString());

      if (alreadyAdded) {
        await createInviteNotification({
          sender: req.user,
          recipientId: targetUser._id,
          recipientEmail: targetUser.email,
          session,
        });
        await populateSession(session);
        return res.status(200).json({
          session,
          message: `${targetUser.name} is already a participant (notification resent)`,
        });
      }

      session.participants.push(targetUser._id);
      if (!session.participant) {
        session.participant = targetUser._id;
      }
      const targetEmail = (targetUser.email || "").toLowerCase().trim();
      session.invitedEmails = session.invitedEmails.filter((e) => e !== targetEmail);

      await session.save();
      await syncUserToStreamSession(session.callId, targetUser);
      await createInviteNotification({
        sender: req.user,
        recipientId: targetUser._id,
        recipientEmail: targetUser.email,
        session,
      });
      await populateSession(session);

      return res.status(200).json({
        session,
        message: `${targetUser.name} added and notified!`,
      });
    }

    // User hasn't signed up yet — save email invite + pending notification
    if (normalizedEmail === (req.user.email || "").toLowerCase().trim()) {
      return res.status(400).json({ message: "Host is already in the session" });
    }

    if (!session.invitedEmails.includes(normalizedEmail)) {
      session.invitedEmails.push(normalizedEmail);
      await session.save();
    }

    await createInviteNotification({
      sender: req.user,
      recipientId: null,
      recipientEmail: normalizedEmail,
      session,
    });

    await populateSession(session);
    return res.status(200).json({
      session,
      message: `Invite notification queued for ${normalizedEmail}. They can join once they sign in.`,
    });
  } catch (error) {
    console.log("Error in addParticipant controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function removeParticipant(req, res) {
  try {
    const { id, participantId } = req.params;
    const hostId = req.user._id;

    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Only the admin can remove participants" });
    }

    const session = await Session.findById(id);
    if (!session) return res.status(404).json({ message: "Session not found" });

    if (session.host.toString() !== hostId.toString()) {
      return res.status(403).json({ message: "Only the meeting creator can remove participants" });
    }

    if (session.status !== "active") {
      return res.status(400).json({ message: "Cannot modify a completed session" });
    }

    const targetUser = await User.findById(participantId);

    session.participants = session.participants.filter(
      (p) => p.toString() !== participantId.toString()
    );
    if (session.participant?.toString() === participantId.toString()) {
      session.participant = session.participants[0] || null;
    }

    await session.save();

    await Notification.deleteMany({
      session: session._id,
      recipient: participantId,
      type: "interview_invite",
    });

    if (targetUser) {
      try {
        await streamClient.video.call("default", session.callId).updateCallMembers({
          remove_members: [targetUser.clerkId],
        });
      } catch (videoErr) {
        console.warn("Warning removing member from Stream video call:", videoErr.message);
      }

      try {
        const channel = chatClient.channel("messaging", session.callId);
        await channel.removeMembers([targetUser.clerkId]);
      } catch (chatErr) {
        console.warn("Warning removing member from Stream chat channel:", chatErr.message);
      }
    }

    await populateSession(session);
    res.status(200).json({ session, message: "Participant removed" });
  } catch (error) {
    console.log("Error in removeParticipant controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function removeInvite(req, res) {
  try {
    const { id } = req.params;
    const email = String(req.body?.email || req.query?.email || "")
      .toLowerCase()
      .trim();

    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Only the admin can remove invites" });
    }

    const session = await Session.findById(id);
    if (!session) return res.status(404).json({ message: "Session not found" });

    if (session.host.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Only the meeting creator can remove invites" });
    }

    session.invitedEmails = session.invitedEmails.filter((e) => e !== email);
    await session.save();

    await Notification.deleteMany({
      session: session._id,
      recipientEmail: email,
      type: "interview_invite",
    });

    await populateSession(session);

    res.status(200).json({ session, message: "Invite removed" });
  } catch (error) {
    console.log("Error in removeInvite controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function endSession(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Only the admin can end the session" });
    }

    const session = await Session.findById(id);

    if (!session) return res.status(404).json({ message: "Session not found" });

    // check if user is the host
    if (session.host.toString() !== userId.toString()) {
      return res.status(403).json({ message: "Only the host can end the session" });
    }

    // check if session is already completed
    if (session.status === "completed") {
      return res.status(400).json({ message: "Session is already completed" });
    }

    // delete stream video call
    try {
      const call = streamClient.video.call("default", session.callId);
      await call.delete({ hard: true });
    } catch (videoErr) {
      console.warn("Warning deleting Stream video call:", videoErr.message);
    }

    // delete stream chat channel
    try {
      const channel = chatClient.channel("messaging", session.callId);
      await channel.delete();
    } catch (chatErr) {
      console.warn("Warning deleting Stream chat channel:", chatErr.message);
    }

    session.status = "completed";
    await session.save();

    res.status(200).json({ session, message: "Session ended successfully" });
  } catch (error) {
    console.log("Error in endSession controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}
