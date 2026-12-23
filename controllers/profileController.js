import bcrypt from "bcrypt";
import crypto from "crypto";
import { Op } from "sequelize";
import sequelize from "../config/database.js";
import brevo from "../config/brevo.js";
import EmailChangeOtp from "../models/emailChangeOtpModel.js";
import User from "../models/userModel.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_LIFETIME_MS = 10 * 60 * 1000;
const OTP_RESEND_DELAY_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

const serializeProfile = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
});

const getProfile = async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: ["id", "name", "email"],
    });
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    return res.json({ success: true, data: serializeProfile(user) });
  } catch (error) {
    console.error("Unable to load profile:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to load profile" });
  }
};

const updateProfileName = async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name || name.length > 60) {
    return res.status(400).json({
      success: false,
      message: "Name must be between 1 and 60 characters",
    });
  }

  try {
    const user = await User.findByPk(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    await user.update({ name });
    return res.json({ success: true, data: serializeProfile(user) });
  } catch (error) {
    console.error("Unable to update profile name:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to update profile name" });
  }
};

const requestEmailChange = async (req, res) => {
  const newEmail =
    typeof req.body?.newEmail === "string"
      ? req.body.newEmail.trim().toLowerCase()
      : "";
  if (newEmail.length > 254 || !EMAIL_PATTERN.test(newEmail)) {
    return res
      .status(400)
      .json({ success: false, message: "Enter a valid email address" });
  }

  try {
    const user = await User.findByPk(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    if (user.email.toLowerCase() === newEmail) {
      return res.status(400).json({
        success: false,
        message: "Enter an email address different from your current one",
      });
    }

    const existingUser = await User.findOne({ where: { email: newEmail } });
    if (existingUser) {
      return res
        .status(409)
        .json({ success: false, message: "That email address is already in use" });
    }

    const existingRequest = await EmailChangeOtp.findOne({
      where: { userId: req.user.id },
    });
    if (
      existingRequest &&
      Date.now() - new Date(existingRequest.createdAt).getTime() <
        OTP_RESEND_DELAY_MS
    ) {
      return res.status(429).json({
        success: false,
        message: "Wait a minute before requesting another verification code",
      });
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = await bcrypt.hash(otp, 10);
    await EmailChangeOtp.destroy({ where: { userId: req.user.id } });
    const verification = await EmailChangeOtp.create({
      userId: req.user.id,
      newEmail,
      otpHash,
      expiresAt: new Date(Date.now() + OTP_LIFETIME_MS),
      attempts: 0,
    });

    try {
      await brevo.transactionalEmails.sendTransacEmail({
        sender: { name: "Group Chat App", email: process.env.EMAIL_USER },
        to: [{ email: newEmail }],
        subject: "Verify your new email address",
        htmlContent: `
          <h2>Email change verification</h2>
          <p>Use this code to confirm your new email address:</p>
          <h1>${otp}</h1>
          <p>This code expires in 10 minutes. If you did not request this change, ignore this email.</p>
        `,
      });
    } catch (error) {
      await verification.destroy();
      throw error;
    }

    return res.json({
      success: true,
      message: `A verification code was sent to ${newEmail}`,
    });
  } catch (error) {
    console.error("Unable to send email change verification:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to send a verification code. Please try again.",
    });
  }
};

const verifyEmailChange = async (req, res) => {
  const newEmail =
    typeof req.body?.newEmail === "string"
      ? req.body.newEmail.trim().toLowerCase()
      : "";
  const otp = typeof req.body?.otp === "string" ? req.body.otp.trim() : "";
  if (
    newEmail.length > 254 ||
    !EMAIL_PATTERN.test(newEmail) ||
    !/^\d{6}$/.test(otp)
  ) {
    return res.status(400).json({
      success: false,
      message: "Enter a valid email address and 6-digit code",
    });
  }

  let transaction;
  try {
    transaction = await sequelize.transaction();
    const verification = await EmailChangeOtp.findOne({
      where: { userId: req.user.id, newEmail },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!verification) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: "Request a verification code for this email first",
      });
    }

    if (Date.now() > new Date(verification.expiresAt).getTime()) {
      await verification.destroy({ transaction });
      await transaction.commit();
      return res.status(400).json({
        success: false,
        message: "Verification code expired. Request a new one.",
      });
    }

    if (verification.attempts >= MAX_OTP_ATTEMPTS) {
      await verification.destroy({ transaction });
      await transaction.commit();
      return res.status(429).json({
        success: false,
        message: "Too many attempts. Request a new verification code.",
      });
    }

    const matches = await bcrypt.compare(otp, verification.otpHash);
    if (!matches) {
      const attempts = verification.attempts + 1;
      if (attempts >= MAX_OTP_ATTEMPTS) {
        await verification.destroy({ transaction });
      } else {
        await verification.update({ attempts }, { transaction });
      }
      await transaction.commit();
      return res.status(attempts >= MAX_OTP_ATTEMPTS ? 429 : 400).json({
        success: false,
        message:
          attempts >= MAX_OTP_ATTEMPTS
            ? "Too many attempts. Request a new verification code."
            : "Invalid verification code",
      });
    }

    const existingUser = await User.findOne({
      where: {
        email: newEmail,
        id: { [Op.ne]: req.user.id },
      },
      transaction,
    });
    if (existingUser) {
      await verification.destroy({ transaction });
      await transaction.commit();
      return res.status(409).json({
        success: false,
        message: "That email address is already in use",
      });
    }

    const user = await User.findByPk(req.user.id, { transaction });
    if (!user) {
      await transaction.rollback();
      return res.status(404).json({ success: false, message: "User not found" });
    }

    await user.update({ email: newEmail }, { transaction });
    await verification.destroy({ transaction });
    await transaction.commit();

    return res.json({ success: true, data: serializeProfile(user) });
  } catch (error) {
    if (transaction && !transaction.finished) {
      await transaction.rollback();
    }
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({
        success: false,
        message: "That email address is already in use",
      });
    }

    console.error("Unable to verify email change:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to update email address",
    });
  }
};

const updatePassword = async (req, res) => {
  const { currentPassword, newPassword, confirmPassword } = req.body || {};
  if (
    typeof currentPassword !== "string" ||
    typeof newPassword !== "string" ||
    typeof confirmPassword !== "string" ||
    !currentPassword ||
    !newPassword ||
    !confirmPassword
  ) {
    return res
      .status(400)
      .json({ success: false, message: "All password fields are required" });
  }
  if (newPassword !== confirmPassword) {
    return res
      .status(400)
      .json({ success: false, message: "New passwords do not match" });
  }

  try {
    const user = await User.findByPk(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const currentPasswordMatches = await bcrypt.compare(
      currentPassword,
      user.password,
    );
    if (!currentPasswordMatches) {
      return res
        .status(400)
        .json({ success: false, message: "Current password is incorrect" });
    }

    const password = await bcrypt.hash(newPassword, 10);
    await user.update({ password });
    return res.json({ success: true, message: "Password updated successfully" });
  } catch (error) {
    console.error("Unable to update password:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to update password" });
  }
};

export {
  getProfile,
  requestEmailChange,
  updatePassword,
  updateProfileName,
  verifyEmailChange,
};
