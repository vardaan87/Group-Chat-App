import express from "express";
import {
  forgotPassword,
  login,
  resetPassword,
  signup,
  verifyOTP,
} from "../controllers/userController.js";

const router = express.Router();

router.post("/login", login);
router.post("/signup", signup);
router.post("/resetpass", forgotPassword);
router.post("/verify-otp", verifyOTP);
router.post("/reset-password", resetPassword);

export default router;
