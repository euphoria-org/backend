const mongoose = require("mongoose");

// MONGO_URL is the cluster address without a database name (query options are fine).
// The database name is passed separately so URLs with "?options" or a trailing slash work.
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URL, { dbName: process.env.MONGO_DB_NAME || "euphoria" });
    console.log("MongoDB connected");
  } catch (err) {
    console.error("MongoDB connection failed:", err.message);
    process.exit(1);
  }
};

module.exports = connectDB;
