/*
  Seeds the question banks for all four tests into the database in MONGO_URL.

    node scripts/seed.js            add questions only where a collection is empty
    node scripts/seed.js --replace  delete and re-insert all four question banks

  Only question collections are touched. Users and results are never modified.
*/
require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const MBTI = require("../models/MBTIModel");
const PERMA = require("../models/PERMAModel");
const IQ = require("../models/IQModel");
const EQ = require("../models/EQModel");
const banks = require("../seed/questions");

const replace = process.argv.includes("--replace");
const sets = [
  ["MBTI", MBTI, banks.mbti],
  ["PERMA", PERMA, banks.perma],
  ["IQ", IQ, banks.iq],
  ["EQ", EQ, banks.eq],
];

(async () => {
  if (!process.env.MONGO_URL) throw new Error("MONGO_URL is not set in .env");
  await mongoose.connect(process.env.MONGO_URL, { dbName: process.env.MONGO_DB_NAME || "euphoria", serverSelectionTimeoutMS: 15000 });
  const host = mongoose.connection.host;
  console.log(`Connected to ${host} (database: euphoria)${replace ? " — replace mode" : ""}`);

  for (const [name, Model, docs] of sets) {
    const existing = await Model.countDocuments();
    if (existing && !replace) {
      console.log(`  ${name.padEnd(6)} skipped: already has ${existing} questions (use --replace to overwrite)`);
      continue;
    }
    if (existing) await Model.deleteMany({});
    await Model.insertMany(docs);
    console.log(`  ${name.padEnd(6)} inserted ${docs.length} questions${existing ? ` (replaced ${existing})` : ""}`);
  }
  await mongoose.disconnect();
})().catch(async (e) => {
  console.error("Seed failed:", e.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
