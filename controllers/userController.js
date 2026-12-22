import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import User from "../models/userModel.js";
import crypto from "crypto";
import ResetPass from "../models/passwordResetModel.js";
import brevo from "../config/brevo.js";
import sequelize from "../config/database.js";

const createToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET_KEY, { expiresIn: "1d" });
};

const signup = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    //Checking all details are entered
    if (!name || !email || !password) {
      return res.json({ success: false, message: "Some details are missing" });
    }

    //Checking user already exists or not
    const exists = await User.findOne({ where: { email } });

    if (exists) {
      return res.json({ success: false, message: "User already exists." });
    }

    //Hashing password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = await User.create({ name, email, password: hashedPassword });

    const token = createToken(user.id);

    res.json({ success: true, message: "User Registered", token });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res
        .status(400)
        .json({ success: false, message: "Email and password are required" });
    }

    const user = await User.findOne({ where: { email } });

    if (!user) {
      return res
        .status(400)
        .json({ success: false, message: "User not registered" });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (isMatch) {
      const token = createToken(user.id);

      res.json({
        success: true,
        message: "User logged in successfully",
        token,
      });
    } else {
      res.json({ success: false, message: "Invalid credentials" });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message });
  }
};

const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    //Validating email
    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required",
      });
    }

    //Finding User
    const user = await User.findOne({ where: { email } });

    if (!user) {
      return res.status(200).json({
        success: true,
        message: "If the account exists, an OTP has been sent.",
      });
    }

    //Generate 6-digit OTP
    const otp = crypto.randomInt(100000, 1000000).toString();

    //Hash OTP
    const otpHash = await bcrypt.hash(otp, 10);

    //Delete previous OTP record
    await ResetPass.destroy({ where: { userId: user.id } });

    //Storing new OTP
    await ResetPass.create({
      userId: user.id,
      otpHash,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      attempts: 0,
      verified: false,
    });

    //Sending OTP through Brevo
    await brevo.transactionalEmails.sendTransacEmail({
      sender: { name: "Group Chat App", email: process.env.EMAIL_USER },
      to: [{ email }],
      subject: "Password Reset OTP",
      htmlContent: `
                    <h2>Password Reset</h2>
                    <p>Your verification code is:</p>
                    <h1>${otp}</h1>
                    <p>If you did not request this, ignore this email.</p>
                    `,
    });

    res.status(200).json({
      success: true,
      message: "If the account exists, an OTP has been sent.",
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message });
  }
};

const verifyOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: "Email and OTP are required",
      });
    }

    //Find user
    const user = await User.findOne({ where: { email } });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired OTP",
      });
    }

    //Find password reset record
    const resetRecord = await ResetPass.findOne({ where: { userId: user.id } });

    if (!resetRecord) {
      return res
        .status(400)
        .json({ success: false, message: "OTP not found. Request a new OTP." });
    }

    //Check expiration
    if (Date.now() > new Date(resetRecord.expiresAt).getTime()) {
      await resetRecord.destroy();

      return res.status(400).json({
        success: false,
        message: "OTP expired. Request a new OTP.",
      });
    }

    // Check attempts
    if (resetRecord.attempts >= 5) {
      await resetRecord.destroy();

      return res.status(429).json({
        success: false,
        message: "Too many attempts. Request a new OTP.",
      });
    }

    //Compare OTP
    const isMatch = await bcrypt.compare(String(otp), resetRecord.otpHash);

    if (!isMatch) {
      await resetRecord.increment("attempts");

      return res.status(400).json({
        success: false,
        message: "Invalid OTP",
      });
    }

    // Mark OTP as verified
    await resetRecord.update({
      verified: true,
    });

    // Generate password reset token
    const resetToken = jwt.sign(
      {
        id: user.id,
        purpose: "password-reset",
      },
      process.env.PASSWORD_RESET_SECRET,
      { expiresIn: "10m" },
    );

    return res.status(200).json({
      success: true,
      message: "OTP verified successfully",
      resetToken,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message });
  }
};

const resetPassword = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const { resetToken, newPassword, confirmPassword } = req.body;

    //Validate input
    if (!resetToken || !newPassword || !confirmPassword) {
      await transaction.rollback();

      return res
        .status(400)
        .json({ success: false, message: "All fields are required" });
    }

    //Check password match
    if (newPassword != confirmPassword) {
      await transaction.rollback();

      return res.status(400).json({
        success: false,
        message: "Passwords do not match",
      });
    }

    let decoded;

    try {
      decoded = jwt.verify(resetToken, process.env.PASSWORD_RESET_SECRET);
    } catch (error) {
      await transaction.rollback();

      return res.status(401).json({
        success: false,
        message: "Invalid or expired reset token",
      });
    }

    //Check token purpose
    if (decoded.purpose !== "password-reset") {
      await transaction.rollback();

      return res.status(401).json({
        success: false,
        message: "Invalid reset token",
      });
    }

    //Find verified OTP record
    const resetRecord = await ResetPass.findOne({
      where: {
        userId: decoded.id,
        verified: true,
      },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!resetRecord) {
      await transaction.rollback();

      return res.status(400).json({
        success: false,
        message: "OTP verification required",
      });
    }

    //Check OTP expiration again
    if (Date.now() > new Date(resetRecord.expiresAt).getTime()) {
      await resetRecord.destroy({ transaction });
      await transaction.commit();

      return res.status(400).json({
        success: false,
        message: "OTP expired. Request a new OTP.",
      });
    }

    //Hash new password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    //Update user password
    await User.update(
      { password: hashedPassword },
      {
        where: { id: decoded.id },
        transaction,
      },
    );

    //Delete password reset record
    await resetRecord.destroy({ transaction });

    //Commit transaction
    await transaction.commit();

    return res.status(200).json({
      success: true,
      message: "Password reset successfully",
    });
  } catch (error) {
    // Rollback only if transaction is still active
    if (!transaction.finished) {
      await transaction.rollback();
    }

    console.error("Reset password error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};

export { signup, login, forgotPassword, verifyOTP, resetPassword };
