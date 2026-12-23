import express from "express";
import {
  forgotPassword,
  login,
  resetPassword,
  signup,
  verifyOTP,
} from "../controllers/userController.js";
import { createMessage, listMessages } from "../controllers/chatController.js";
import authenticateToken from "../middlewares/authenticateToken.js";

const router = express.Router();

router.post("/login", login);
router.post("/signup", signup);
router.post("/resetpass", forgotPassword);
router.post("/verify-otp", verifyOTP);
router.post("/reset-password", resetPassword);
router.get("/messages", authenticateToken, listMessages);
router.post("/messages", authenticateToken, createMessage);

export default router;
