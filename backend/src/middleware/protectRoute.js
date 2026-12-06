import { clerkClient, getAuth } from "@clerk/express";
import User from "../models/User.js";
import Session from "../models/Session.js";
import Notification from "../models/Notification.js";
import { upsertStreamUser } from "../lib/stream.js";

async function linkPendingInvites(user) {
  const userEmail = (user.email || "").toLowerCase().trim();
  if (!userEmail) return;

  try {
    await Notification.updateMany(
      { recipient: null, recipientEmail: userEmail },
      { $set: { recipient: user._id } }
    );

    const invitedSessions = await Session.find({
      status: "active",
      invitedEmails: userEmail,
      host: { $ne: user._id },
    });

    for (const session of invitedSessions) {
      if (!session.participants.some((p) => p.toString() === user._id.toString())) {
        session.participants.push(user._id);
      }
      if (!session.participant) {
        session.participant = user._id;
      }
      session.invitedEmails = session.invitedEmails.filter((e) => e !== userEmail);
      await session.save();
    }
  } catch (err) {
    console.warn("Warning linking pending invites for user:", err.message);
  }
}

export const protectRoute = async (req, res, next) => {
  try {
    const { userId: clerkId } = getAuth(req);

    if (!clerkId) return res.status(401).json({ message: "Unauthorized - invalid token" });

    // find user in db by clerk ID
    let user = await User.findOne({ clerkId });

    // auto-sync from Clerk if webhook/Inngest hasn't created the user yet
    if (!user) {
      try {
        const clerkUser = await clerkClient.users.getUser(clerkId);
        const primaryEmail =
          clerkUser.emailAddresses?.find((e) => e.id === clerkUser.primaryEmailAddressId)
            ?.emailAddress ||
          clerkUser.emailAddresses?.[0]?.emailAddress ||
          "";

        if (primaryEmail) {
          const fullName =
            `${clerkUser.firstName || ""} ${clerkUser.lastName || ""}`.trim() ||
            clerkUser.username ||
            primaryEmail.split("@")[0];

          const hasAdmin = await User.exists({ role: "admin" });
          const assignedRole = hasAdmin ? "participant" : "admin";

          user = await User.findOneAndUpdate(
            { clerkId },
            {
              $setOnInsert: {
                clerkId,
                email: primaryEmail,
                name: fullName,
                profileImage: clerkUser.imageUrl || "",
                role: assignedRole,
              },
            },
            { upsert: true, new: true }
          );

          await upsertStreamUser({
            id: user.clerkId,
            name: user.name,
            image: user.profileImage,
          });
        }
      } catch (syncError) {
        console.error("Error auto-syncing Clerk user:", syncError);
      }
    } else if (!user.role) {
      const hostedAny = await Session.exists({ host: user._id });
      const hasAdmin = await User.exists({ role: "admin" });
      user.role = hostedAny || !hasAdmin ? "admin" : "participant";
      await user.save();
    }

    if (!user) return res.status(404).json({ message: "User not found" });

    await linkPendingInvites(user);

    // attach user to req
    req.user = user;

    next();
  } catch (error) {
    console.error("Error in protectRoute middleware", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const requireAdmin = (req, res, next) => {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ message: "Only admins can perform this action" });
  }
  next();
};
