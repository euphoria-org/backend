const UserModel = require("../models/UserModel");
const MBTIResult = require("../models/MBTIResult");
const PERMAResult = require("../models/PERMAResult");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { sendPasswordResetEmail, sendInBackground } = require("../utils/emailService");
const { hashToken, issueVerification, canResend } = require("../utils/emailVerification");

// Emails are stored as typed, so look them up ignoring case ("Ananya@…" and "ananya@…" match).
const byEmail = (email) => ({
  email: new RegExp(`^${String(email).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
});

// Same rule as the frontend: at least 8 characters with a letter and a number.
const passwordProblem = (pw) =>
  typeof pw !== "string" || pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)
    ? "Password must be at least 8 characters and include a letter and a number"
    : null;

const generateToken = (userId) => {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "1d",
  });
};

exports.signup = async (req, res) => {
  try {
    const { name, email, password, confirmPassword } = req.body;

    if (!name || !email || !password || !confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Passwords do not match",
      });
    }

    if (passwordProblem(password)) {
      return res.status(400).json({ success: false, message: passwordProblem(password) });
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Invalid email format",
      });
    }
    const existingUser = await UserModel.findOne({ email });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: "User already exists with this email",
      });
    }
    const user = new UserModel({
      name,
      email,
      password,
      authProvider: "local",
    });

    await user.save();
    const token = generateToken(user._id);

    // Send a link to confirm the email address belongs to them.
    const mail = await issueVerification(user);

    const userResponse = { ...user.toObject() };
    delete userResponse.password;
    delete userResponse.emailVerificationToken;

    res.status(201).json({
      success: true,
      verificationEmailSent: mail.sent,
      message: mail.sent
        ? "Account created. Check your email to verify your address."
        : "Account created.",
      data: {
        user: userResponse,
        token,
      },
    });
  } catch (error) {
    console.error("Signup error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }
    const user = await UserModel.findOne(byEmail(email));
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }
    // Check if user has a password set (for Google users who have set a password)
    if (user.authProvider !== "local" && !user.password) {
      return res.status(400).json({
        success: false,
        message: `Please sign in with ${user.authProvider}`,
      });
    }

    // If Google user doesn't have a password set, require Google sign-in
    if (user.authProvider === "google" && !user.password) {
      return res.status(400).json({
        success: false,
        message: "Please sign in with Google or reset your password to set one",
      });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }
    const token = generateToken(user._id);
    const userResponse = { ...user.toObject() };
    delete userResponse.password;

    res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        user: userResponse,
        token,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};
exports.getProfile = async (req, res) => {
  try {
    const user = await UserModel.findById(req.user._id)
      .select("-password")
      .populate("mbtiResults");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error) {
    console.error("Get profile error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};
exports.updateProfile = async (req, res) => {
  try {
    const { name, email } = req.body;
    const userId = req.user._id;
    if (!name || !email) {
      return res.status(400).json({
        success: false,
        message: "Name and email are required",
      });
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Invalid email format",
      });
    }
    const existingUser = await UserModel.findOne({
      email,
      _id: { $ne: userId },
    });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: "Email is already taken",
      });
    }
    const user = await UserModel.findById(userId);
    const emailChanged = user.email !== email;
    user.name = name;
    if (emailChanged) {
      // A new address must be verified again before it is trusted.
      user.email = email;
      user.isEmailVerified = false;
    }
    await user.save();
    if (emailChanged) await issueVerification(user);

    const updatedUser = await UserModel.findById(userId).select("-password");
    res.status(200).json({
      success: true,
      message: emailChanged
        ? "Profile updated. Check your new email address for a verification link."
        : "Profile updated successfully",
      data: updatedUser,
    });
  } catch (error) {
    console.error("Update profile error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.updatePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmNewPassword } = req.body;
    const userId = req.user._id;

    if (!currentPassword || !newPassword || !confirmNewPassword) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    if (newPassword !== confirmNewPassword) {
      return res.status(400).json({
        success: false,
        message: "New passwords do not match",
      });
    }

    if (passwordProblem(newPassword)) {
      return res.status(400).json({ success: false, message: passwordProblem(newPassword) });
    }
    const user = await UserModel.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Allow password updates for all users, including Google OAuth users
    // For Google OAuth users, if they don't have a current password, we'll skip the current password check
    let isCurrentPasswordValid = true;

    if (user.authProvider === "local" || user.password) {
      // Only check current password if user has a password set (local users or Google users who set a password)
      isCurrentPasswordValid = await bcrypt.compare(
        currentPassword,
        user.password || ""
      );
    } else {
      // For Google users without a password, we'll require them to verify their identity differently
      // For now, we'll allow them to set a password without current password verification
      isCurrentPasswordValid = true;
    }

    if (!isCurrentPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect",
      });
    }

    // Update password - the pre-save hook in UserModel will hash it automatically
    user.password = newPassword;
    await user.save();

    res.status(200).json({
      success: true,
      message: "Password updated successfully",
    });
  } catch (error) {
    console.error("Update password error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.forgotPassword = async (req, res) => {
  try {
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required",
      });
    }

    const user = await UserModel.findOne(byEmail(email));
    if (!user) {
      return res.status(200).json({
        success: true,
        message: "If the email exists, a reset link has been sent",
      });
    }

    // Allow password reset for all users, including Google OAuth users
    // Google users can set a new password to use for future logins

    const resetToken = crypto.randomBytes(32).toString("hex");
    const resetTokenExpiry = Date.now() + 3600000; // 1 hour
    user.passwordResetToken = hashToken(resetToken); // only the hash is stored
    user.passwordResetExpires = resetTokenExpiry;
    await user.save();

    // Sent in the background so the page answers straight away even if the mail server is slow.
    sendInBackground(sendPasswordResetEmail(user.email, user.name, resetToken), "Password reset email");
    // Same response whether or not the account exists or the email sent, so this
    // endpoint can't be used to discover which emails are registered.
    res.status(200).json({
      success: true,
      message: "If the email exists, a reset link has been sent",
    });
  } catch (error) {
    console.error("Forgot password error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const { token } = req.params;
    const { newPassword, confirmNewPassword } = req.body;

    if (!newPassword || !confirmNewPassword) {
      return res.status(400).json({
        success: false,
        message: "Password and confirmation are required",
      });
    }

    if (newPassword !== confirmNewPassword) {
      return res.status(400).json({
        success: false,
        message: "Passwords do not match",
      });
    }

    if (passwordProblem(newPassword)) {
      return res.status(400).json({ success: false, message: passwordProblem(newPassword) });
    }

    const user = await UserModel.findOne({
      passwordResetToken: hashToken(String(token)),
      passwordResetExpires: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired reset token",
      });
    }
    user.password = newPassword;
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save();

    res.status(200).json({
      success: true,
      message: "Password reset successfully",
    });
  } catch (error) {
    console.error("Reset password error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Get user's MBTI results
exports.getUserMBTIResults = async (req, res) => {
  try {
    const userId = req.user._id;

    // Get user with populated MBTI results
    const user = await UserModel.findById(userId)
      .select("mbtiResults")
      .populate({
        path: "mbtiResults",
        select: "mbtiType scores completedAt createdAt",
        options: { sort: { completedAt: -1 } }, // Sort by most recent first
      });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    res.status(200).json({
      success: true,
      data: user.mbtiResults,
      count: user.mbtiResults.length,
    });
  } catch (error) {
    console.error("Get user MBTI results error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Get user's PERMA results
exports.getUserPERMAResults = async (req, res) => {
  try {
    const userId = req.user._id;

    // Get user with populated PERMA results
    const user = await UserModel.findById(userId)
      .select("permaResults")
      .populate({
        path: "permaResults",
        select: "scores wellbeingLevel averageScore totalScore completedAt createdAt",
        options: { sort: { completedAt: -1 } }, // Sort by most recent first
      });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    res.status(200).json({
      success: true,
      data: user.permaResults,
      count: user.permaResults.length,
    });
  } catch (error) {
    console.error("Get user PERMA results error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// POST /api/user/verify-email  { token }  (public: the link works even when signed out)
exports.verifyEmail = async (req, res) => {
  try {
    const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
    if (!/^[a-f0-9]{64}$/.test(token)) {
      return res.status(400).json({ success: false, code: "invalid", message: "This verification link isn't valid." });
    }
    const user = await UserModel.findOne({ emailVerificationToken: hashToken(token) }).select("+emailVerificationToken");
    if (!user) {
      return res.status(400).json({
        success: false,
        code: "invalid",
        message: "This verification link isn't valid or has already been used.",
      });
    }
    if (!user.emailVerificationExpires || user.emailVerificationExpires < new Date()) {
      return res.status(400).json({ success: false, code: "expired", message: "This verification link has expired." });
    }
    user.isEmailVerified = true;
    user.emailVerificationToken = undefined;
    user.emailVerificationExpires = undefined;
    await user.save();
    res.status(200).json({ success: true, message: "Email verified", data: { email: user.email } });
  } catch (error) {
    console.error("Verify email error:", error);
    res.status(500).json({ success: false, message: "Couldn't verify your email. Try again." });
  }
};

// POST /api/user/resend-verification  (signed in)
exports.resendVerification = async (req, res) => {
  try {
    const user = await UserModel.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });
    if (user.isEmailVerified) {
      return res.status(200).json({ success: true, alreadyVerified: true, message: "Your email is already verified." });
    }
    if (!canResend(user)) {
      return res.status(429).json({ success: false, message: "We just sent a link. Wait a minute before asking for another." });
    }
    const mail = await issueVerification(user);
    if (!mail.sent) {
      return res.status(503).json({ success: false, message: "We couldn't send the email right now. Try again later." });
    }
    res.status(200).json({ success: true, message: `We sent a new link to ${user.email}.` });
  } catch (error) {
    console.error("Resend verification error:", error);
    res.status(500).json({ success: false, message: "Couldn't send a new link. Try again." });
  }
};
