const { rateLimit } = require("express-rate-limit");

// Limits are per client IP. On Azure the app sits behind a proxy, so index.js sets
// `trust proxy` for these to see the real IP instead of the proxy's.
const limiter = (windowMinutes, limit, message) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message },
  });

module.exports = {
  // Everything: a generous ceiling against floods.
  general: limiter(15, 600, "Too many requests. Please slow down and try again shortly."),
  // Sign-in, sign-up, password reset and verification: slows down guessing and spam.
  auth: limiter(15, 30, "Too many attempts. Please wait a few minutes and try again."),
  // Aura chat: each message is a paid AI request.
  chat: limiter(10, 30, "You're sending messages quickly. Please wait a few minutes and try again."),
  // Guest test submissions and result claims.
  submissions: limiter(60, 40, "Too many test submissions from this connection. Please try again later."),
};
