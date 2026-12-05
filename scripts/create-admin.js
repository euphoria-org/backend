/*
  Creates an admin account directly in the database in MONGO_URL.

    npm run create-admin -- <username> <email> <password>

  Use this instead of the public /api/admin/signup endpoint. The password is hashed with
  bcrypt (12 rounds), the same as the app. It is never printed.
*/
require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const AdminModel = require("../models/AdminModel");

const [username, email, password] = process.argv.slice(2);

(async () => {
  if (!username || !email || !password) {
    console.error("Usage: npm run create-admin -- <username> <email> <password>");
    process.exit(1);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("That email address doesn't look valid.");
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new Error("Use a password of at least 8 characters with a letter and a number.");
  }

  await mongoose.connect(process.env.MONGO_URL, { dbName: process.env.MONGO_DB_NAME || "euphoria", serverSelectionTimeoutMS: 15000 });
  const exists = await AdminModel.findOne({ $or: [{ email }, { username }] });
  if (exists) throw new Error("An admin with this email or username already exists.");

  await AdminModel.create({ username, email, password: await bcrypt.hash(password, 12) });
  console.log(`Admin "${username}" created. Sign in at the admin panel with ${email}.`);
  await mongoose.disconnect();
})().catch(async (e) => {
  console.error("Couldn't create admin:", e.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
