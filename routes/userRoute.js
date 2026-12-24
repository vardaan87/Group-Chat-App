import express from "express";
import {
  forgotPassword,
  login,
  resetPassword,
  signup,
  verifyOTP,
} from "../controllers/userController.js";
import { createMessage, listMessages } from "../controllers/chatController.js";
import {
  createConversation,
  createDirectMessage,
  getUnreadConversations,
  listConversations,
  listDirectMessages,
  listUsers,
  markConversationRead,
} from "../controllers/conversationController.js";
import {
  getProfile,
  requestEmailChange,
  updatePassword,
  updateProfileName,
  verifyEmailChange,
} from "../controllers/profileController.js";
import authenticateToken from "../middlewares/authenticateToken.js";
import { addGroupMembers, createGroup, createGroupMessage, deleteGroup, leaveGroup, listGroupMembers, listGroupMessages, listGroups, removeGroupMember } from "../controllers/groupController.js";
import {
  deleteMediaMessage,
  receiveMedia,
  uploadMedia,
} from "../controllers/mediaController.js";

const router = express.Router();

router.post("/login", login);
router.post("/signup", signup);
router.post("/resetpass", forgotPassword);
router.post("/verify-otp", verifyOTP);
router.post("/reset-password", resetPassword);
router.get("/profile", authenticateToken, getProfile);
router.patch("/profile/name", authenticateToken, updateProfileName);
router.post("/profile/email/request", authenticateToken, requestEmailChange);
router.post("/profile/email/verify", authenticateToken, verifyEmailChange);
router.patch("/profile/password", authenticateToken, updatePassword);
router.get("/messages", authenticateToken, listMessages);
router.post("/messages", authenticateToken, createMessage);
router.get("/users", authenticateToken, listUsers);
router.get("/unread", authenticateToken, getUnreadConversations);
router.post("/read-state", authenticateToken, markConversationRead);
router.get("/conversations", authenticateToken, listConversations);
router.post("/conversations", authenticateToken, createConversation);
router.get(
  "/conversations/:conversationId/messages",
  authenticateToken,
  listDirectMessages,
);
router.post(
  "/conversations/:conversationId/messages",
  authenticateToken,
  createDirectMessage,
);
router.get("/groups", authenticateToken, listGroups);
router.post("/groups", authenticateToken, createGroup);
router.delete("/groups/:groupId", authenticateToken, deleteGroup);
router.post("/groups/:groupId/members", authenticateToken, addGroupMembers);
router.post("/groups/:groupId/leave", authenticateToken, leaveGroup);
router.get("/groups/:groupId/members", authenticateToken, listGroupMembers);
router.delete("/groups/:groupId/members/:userId", authenticateToken, removeGroupMember);
router.get("/groups/:groupId/messages", authenticateToken, listGroupMessages);
router.post("/groups/:groupId/messages", authenticateToken, createGroupMessage);
router.post("/media", authenticateToken, receiveMedia, uploadMedia);
router.delete("/media", authenticateToken, deleteMediaMessage);

export default router;
