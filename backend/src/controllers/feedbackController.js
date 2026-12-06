import Feedback from "../models/Feedback.js";
import Notification from "../models/Notification.js";
import Session from "../models/Session.js";

export async function submitFeedback(req, res) {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Only admins can submit interview feedback" });
    }

    const {
      sessionId,
      participantId,
      rating,
      recommendation = "hire",
      technicalScore = 3,
      communicationScore = 3,
      problemSolvingScore = 3,
      strengths = "",
      improvements = "",
      comments,
    } = req.body;

    if (!sessionId || !participantId || !rating || !comments?.trim()) {
      return res.status(400).json({
        message: "Session, participant, rating, and comments are required",
      });
    }

    const session = await Session.findById(sessionId);
    if (!session) {
      return res.status(404).json({ message: "Session not found" });
    }

    if (session.host.toString() !== req.user._id.toString()) {
      return res
        .status(403)
        .json({ message: "Only the session creator can submit feedback for this interview" });
    }

    const isSessionParticipant =
      session.participant?.toString() === participantId.toString() ||
      session.participants.some((p) => p.toString() === participantId.toString());

    if (!isSessionParticipant) {
      return res.status(400).json({
        message: "Selected user is not a participant in this session",
      });
    }

    const feedback = await Feedback.findOneAndUpdate(
      { session: sessionId, participant: participantId },
      {
        $set: {
          session: sessionId,
          admin: req.user._id,
          participant: participantId,
          rating: Number(rating),
          recommendation,
          technicalScore: Number(technicalScore),
          communicationScore: Number(communicationScore),
          problemSolvingScore: Number(problemSolvingScore),
          strengths: strengths.trim(),
          improvements: improvements.trim(),
          comments: comments.trim(),
        },
      },
      { upsert: true, new: true, runValidators: true }
    )
      .populate("session", "problem difficulty status createdAt")
      .populate("admin", "name email profileImage")
      .populate("participant", "name email profileImage");

    await Notification.findOneAndUpdate(
      { session: sessionId, recipient: participantId, type: "interview_feedback" },
      {
        $set: {
          recipient: participantId,
          sender: req.user._id,
          session: sessionId,
          type: "interview_feedback",
          title: "Interview Feedback Received",
          message: `${req.user.name} shared feedback for your "${session.problem}" interview.`,
          isRead: false,
        },
      },
      { upsert: true, new: true }
    );

    res.status(200).json({
      feedback,
      message: "Interview feedback sent to participant",
    });
  } catch (error) {
    console.log("Error in submitFeedback controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function getMyFeedback(req, res) {
  try {
    const feedbacks = await Feedback.find({ participant: req.user._id })
      .populate("session", "problem difficulty status createdAt")
      .populate("admin", "name email profileImage")
      .sort({ createdAt: -1 });

    res.status(200).json({ feedbacks });
  } catch (error) {
    console.log("Error in getMyFeedback controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function getGivenFeedback(req, res) {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Only admins can view given feedback" });
    }

    const feedbacks = await Feedback.find({ admin: req.user._id })
      .populate("session", "problem difficulty status createdAt")
      .populate("participant", "name email profileImage")
      .sort({ createdAt: -1 });

    res.status(200).json({ feedbacks });
  } catch (error) {
    console.log("Error in getGivenFeedback controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function getSessionFeedback(req, res) {
  try {
    const { sessionId } = req.params;
    const session = await Session.findById(sessionId);

    if (!session) {
      return res.status(404).json({ message: "Session not found" });
    }

    const isHost = session.host.toString() === req.user._id.toString();
    const isParticipant =
      session.participant?.toString() === req.user._id.toString() ||
      session.participants.some((p) => p.toString() === req.user._id.toString());

    if (!isHost && !isParticipant) {
      return res.status(403).json({ message: "Access denied" });
    }

    const query = isHost
      ? { session: sessionId }
      : { session: sessionId, participant: req.user._id };

    const feedbacks = await Feedback.find(query)
      .populate("admin", "name email profileImage")
      .populate("participant", "name email profileImage");

    res.status(200).json({ feedbacks });
  } catch (error) {
    console.log("Error in getSessionFeedback controller:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
}
