/*
  Checks required settings at startup so the server never runs with unsafe defaults
  (for example signing tokens with a fallback secret).
*/
const REQUIRED = ["MONGO_URL", "JWT_SECRET"];

module.exports = function checkEnv() {
  const missing = REQUIRED.filter((k) => !process.env[k]);
  if (missing.length) {
    console.error(`Missing required environment variables: ${missing.join(", ")}. See .env.example.`);
    process.exit(1);
  }
  if (process.env.JWT_SECRET.length < 32) {
    console.error("JWT_SECRET is too short. Use at least 32 random characters.");
    process.exit(1);
  }
  if (process.env.NODE_ENV === "production") {
    for (const k of ["FRONTEND_URL", "ADMIN_URL"]) {
      if (!process.env[k] || process.env[k].includes("localhost")) {
        console.warn(`Warning: ${k} should be set to the production URL.`);
      }
    }
  }
};
