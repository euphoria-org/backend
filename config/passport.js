const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const UserModel = require("../models/UserModel");
const { sendAccountConfirmationEmail, sendInBackground } = require("../utils/emailService");
const crypto = require("crypto");

// The app uses JWTs, not sessions, so users are never serialized into a session.
passport.googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  // Must exactly match an Authorized redirect URI in Google Cloud Console.
  const getCallbackURL = () =>
    process.env.GOOGLE_CALLBACK_URL || `${(process.env.PRODUCTION_URL || "http://localhost:8080").replace(/\/+$/, "")}/auth/google/callback`;

  const callbackURL = getCallbackURL();
  console.log('Google OAuth Callback URL:', callbackURL);

  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: callbackURL,
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value?.toLowerCase();
          if (!email) return done(null, false, { message: "Your Google account has no email address." });
          
          let user = await UserModel.findOne({
            $or: [
              { googleId: profile.id },
              { auth0Id: profile.id }, 
              { email },
            ],
          });

          if (user) {
            let needsUpdate = false;

            // Matched only by email to an account that never proved it owns that address:
            // Google just did, so lock out whoever created it (reset its password) and verify it.
            const matchedByEmailOnly = user.googleId !== profile.id && user.auth0Id !== profile.id;
            if (matchedByEmailOnly && !user.isEmailVerified) {
              user.password = crypto.randomBytes(24).toString("hex");
              needsUpdate = true;
            }
            if (!user.isEmailVerified) {
              user.isEmailVerified = true;
              needsUpdate = true;
            }

            if (!user.googleId && profile.id) {
              user.googleId = profile.id;
              needsUpdate = true;
            }

            if (!user.auth0Id && profile.id) {
              user.auth0Id = profile.id;
              needsUpdate = true;
            }

            if (user.authProvider !== "google") {
              user.authProvider = "google";
              needsUpdate = true;
            }

            if (needsUpdate) {
              await user.save();
            }

            return done(null, user);
          }

          const temporaryPassword = crypto.randomBytes(12).toString("hex");

          user = new UserModel({
            googleId: profile.id,
            auth0Id: profile.id, // Keep for backward compatibility
            name:
              profile.displayName ||
              profile.name?.givenName + " " + profile.name?.familyName ||
              "Google User",
            email,
            password: temporaryPassword, // This will be hashed by the pre-save hook
            authProvider: "google",
            isEmailVerified: true, // Google emails are verified
          });

          await user.save();
          // Welcome email without credentials. Google users can set a password later via
          // "Forgot password" if they want to sign in with email too.
          // Sent in the background: sign-in must never wait for email (a slow or blocked mail
          // server used to leave Google's "Continue" button spinning).
          sendInBackground(sendAccountConfirmationEmail(user.email, user.name), "Welcome email");

          return done(null, user);
        } catch (error) {
          console.error("Google OAuth error:", error);
          return done(error, null);
        }
      }
    )
  );
} else {
  console.warn(
    "Google OAuth credentials not found. Google authentication will be disabled."
  );
  console.warn(
    "Please set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your .env file"
  );
}

module.exports = passport;
