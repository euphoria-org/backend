require("dotenv").config({ quiet: true });
require("./config/env")();

const crypto = require("crypto");
const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const passport = require("./config/passport");
const connectDB = require("./config/database");
const limits = require("./middleware/rateLimits");
const { sanitizeInput, hideErrorDetails, notFound, errorHandler } = require("./middleware/security");

const app = express();
const isProduction = process.env.NODE_ENV === "production";
const FRONTEND_URL = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "");

// Azure App Service sits behind a proxy: trust it so req.ip (used by rate limits) is the visitor's IP.
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(helmet());

/* ------------------------------- CORS ------------------------------- */
// Only the Euphoria frontend and admin panel may call the API from a browser.
const allowedOrigins = new Set(
  [process.env.FRONTEND_URL, process.env.ADMIN_URL]
    .filter(Boolean)
    .map((u) => u.replace(/\/+$/, ""))
    .concat(isProduction ? [] : ["http://localhost:5173", "http://localhost:5174", "http://localhost:5175"])
);
app.use(
  cors({
    origin: (origin, callback) => callback(null, !origin || allowedOrigins.has(origin)),
    credentials: true,
  })
);

/* ------------------------------ Parsing ------------------------------ */
app.use(express.json({ limit: "50kb" }));
app.use(sanitizeInput);
app.use(hideErrorDetails);

/* ----------------------- Session (OAuth state only) ----------------------- */
// The app authenticates with JWTs. A short-lived session only carries Google's OAuth `state`
// value between /auth/google and the callback, to block forged sign-in requests (CSRF).
app.use(
  session({
    name: "euphoria.oauth",
    secret: process.env.SESSION_SECRET || crypto.createHash("sha256").update(`${process.env.JWT_SECRET}:session`).digest("hex"),
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, secure: isProduction, sameSite: "lax", maxAge: 10 * 60 * 1000 },
  })
);
app.use(passport.initialize());

/* ---------------------------- Rate limits ---------------------------- */
app.use(limits.general);
app.post(
  [
    "/api/user/login",
    "/api/user/signup",
    "/api/user/forgot-password",
    "/api/user/reset-password/:token",
    "/api/user/verify-email",
    "/api/user/resend-verification",
    "/api/admin/login",
  ],
  limits.auth
);
app.post(["/api/chatbot/message", "/api/chatbot/stream"], limits.chat);
app.post(["/api/:test/submit-test-guest", "/api/:test/claim-result"], limits.submissions);

/* ------------------------------- Routes ------------------------------- */
app.use("/api/mbti", require("./routes/MBTIRouter"));
app.use("/api/admin", require("./routes/AdminRouter"));
app.use("/api/user", require("./routes/UserRouter"));
app.use("/api/chatbot", require("./routes/ChatBotRouter"));
app.use("/api/perma", require("./routes/PERMARouter"));
app.use("/api/iq", require("./routes/IQRouter"));
app.use("/api/contact", require("./routes/ContactRouter"));
app.use("/api/eq", require("./routes/EQRouter"));

/* --------------------------- Google sign-in --------------------------- */
if (passport.googleEnabled) {
  app.get("/auth/google", limits.auth, passport.authenticate("google", { scope: ["profile", "email"], session: false, state: true }));

  app.get(
    "/auth/google/callback",
    passport.authenticate("google", { session: false, failureRedirect: "/auth/failure" }),
    (req, res) => {
      const token = jwt.sign({ id: req.user._id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "7d" });
      // The token goes in the URL fragment (#), which browsers never send to servers or log.
      res.redirect(`${FRONTEND_URL}/auth/success#token=${encodeURIComponent(token)}`);
    }
  );

  app.get("/auth/failure", (req, res) => res.redirect(`${FRONTEND_URL}/login?error=google_auth_failed`));
} else {
  const notConfigured = (req, res) => res.redirect(`${FRONTEND_URL}/login?error=oauth_not_configured`);
  app.get(["/auth/google", "/auth/google/callback", "/auth/failure"], notConfigured);
}

/* ------------------------------- Health ------------------------------- */
const health = (req, res) => res.status(200).json({ success: true, message: "Server is running", timestamp: new Date().toISOString() });
app.get("/api/health", health);
app.get("/", health);

app.use(notFound);
app.use(errorHandler);

/* ------------------------------- Start ------------------------------- */
const port = process.env.PORT || 8080;
connectDB().then(() => {
  app.listen(port, () => {
    console.log(`Euphoria API listening on port ${port}`);
    console.log(require("./utils/emailService").describeEmailSetup());
  });
});

module.exports = app;
