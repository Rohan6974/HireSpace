import express from "express";
import { protectRoute } from "../middleware/protectRoute.js";
import {
  addParticipant,
  createSession,
  endSession,
  getActiveSessions,
  getMyRecentSessions,
  getSessionById,
  joinSession,
  removeInvite,
  removeParticipant,
  searchUsers,
} from "../controllers/sessionController.js";

const router = express.Router();

router.post("/", protectRoute, createSession);
router.get("/active", protectRoute, getActiveSessions);
router.get("/my-recent", protectRoute, getMyRecentSessions);
router.get("/users", protectRoute, searchUsers);

router.get("/:id", protectRoute, getSessionById);
router.post("/:id/join", protectRoute, joinSession);
router.post("/:id/participants", protectRoute, addParticipant);
router.delete("/:id/participants/:participantId", protectRoute, removeParticipant);
router.delete("/:id/invites", protectRoute, removeInvite);
router.post("/:id/end", protectRoute, endSession);

export default router;
