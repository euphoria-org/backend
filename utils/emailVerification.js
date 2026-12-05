const crypto = require("crypto");
const { sendVerificationEmail } = require("./emailService");

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // links work for 24 hours
const RESEND_COOLDOWN_MS = 60 * 1000; // at most one email a minute

const hashToken = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");

/*
  Creates a fresh verification link for the user, stores only its hash, saves the user and
  emails the link. Never throws because of email problems; returns { sent, skipped }.
*/
const issueVerification = async (user) => {
  const token = crypto.randomBytes(32).toString("hex");
  user.emailVerificationToken = hashToken(token);
  user.emailVerificationExpires = new Date(Date.now() + TOKEN_TTL_MS);
  user.emailVerificationSentAt = new Date();
  await user.save();
  try {
    const res = await sendVerificationEmail(user.email, user.name, token);
    return { sent: !!res?.success, skipped: !!res?.skipped };
  } catch (error) {
    console.error("Failed to send verification email:", error.message);
    return { sent: false, skipped: false };
  }
};

const canResend = (user) =>
  !user.emailVerificationSentAt || Date.now() - new Date(user.emailVerificationSentAt).getTime() > RESEND_COOLDOWN_MS;

module.exports = { hashToken, issueVerification, canResend };
