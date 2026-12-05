/*
  Sample data so the admin dashboard has something to show in a demo.

    npm run seed:demo             add ~4 months of sample users, results, chats, messages and admin logs
    npm run seed:demo -- --remove delete everything this script added (nothing else is touched)

  Every document created here is recorded in the "demoseeds" collection, and --remove deletes
  exactly those IDs. Sample accounts get a random password nobody knows, so they can't sign in.
  No emails are sent. This is sample data: don't present it as real usage.
*/
require("dotenv").config({ quiet: true });
const crypto = require("crypto");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const UserModel = require("../models/UserModel");
const AdminModel = require("../models/AdminModel");
const AdminLog = require("../models/AdminLog");
const ContactMessage = require("../models/ContactMessage");
const ChatConversation = require("../models/ChatConversation");
const MBTIResult = require("../models/MBTIResult");
const PERMAResult = require("../models/PERMAResult");
const IQResult = require("../models/IQResult");
const EQResult = require("../models/EQResult");

const REMOVE = process.argv.includes("--remove");
const DAYS = 120;
const DAY = 864e5;

// ---------- deterministic randomness ----------
let seed = 20261205;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const chance = (p) => rnd() < p;
const normal = (mean, sd) => {
  const u = 1 - rnd();
  const v = rnd();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const weighted = (entries) => {
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rnd() * total;
  for (const [v, w] of entries) if ((r -= w) <= 0) return v;
  return entries[entries.length - 1][0];
};
const round1 = (v) => Math.round(v * 10) / 10;

// ---------- names ----------
const FIRST_F = ["Aanya", "Ananya", "Diya", "Ishita", "Kavya", "Meera", "Nandini", "Priya", "Riya", "Saanvi", "Shreya", "Sneha", "Tanvi", "Aditi", "Pooja", "Neha", "Divya", "Anjali", "Ritika", "Simran", "Harleen", "Gurleen", "Fatima", "Zoya", "Ayesha", "Sana", "Lakshmi", "Keerthana", "Divyashree", "Swathi", "Aishwarya", "Bhavana", "Pallavi", "Madhuri", "Sayali", "Rutuja", "Shruti", "Nikita", "Mitali", "Payal", "Debolina", "Ankita", "Sreya", "Moumita", "Jyoti", "Khushi", "Mansi", "Radhika", "Tanya", "Avni", "Navya", "Ira", "Myra", "Anushka", "Trisha", "Nisha", "Rashmi", "Deepa", "Gayatri", "Nithya"];
const FIRST_M = ["Aarav", "Vihaan", "Arjun", "Aditya", "Rohan", "Karan", "Rahul", "Siddharth", "Ishaan", "Kabir", "Aryan", "Dev", "Yash", "Varun", "Nikhil", "Pranav", "Harsh", "Kunal", "Abhishek", "Ankit", "Amit", "Saurabh", "Gaurav", "Manish", "Rajat", "Vikram", "Harpreet", "Gurpreet", "Mohammed", "Imran", "Faizan", "Arif", "Karthik", "Srinivas", "Venkatesh", "Arun", "Prasanth", "Naveen", "Suresh", "Vishnu", "Akshay", "Omkar", "Tejas", "Sahil", "Soham", "Aniket", "Sourav", "Arnab", "Debashish", "Ritwik", "Ayush", "Tushar", "Shubham", "Mayank", "Parth", "Dhruv", "Reyansh", "Atharv", "Rudra", "Advait"];
const LAST = ["Sharma", "Verma", "Gupta", "Agarwal", "Mehta", "Shah", "Patel", "Desai", "Joshi", "Kulkarni", "Deshpande", "Patil", "Pawar", "Jadhav", "Singh", "Kaur", "Gill", "Sandhu", "Malhotra", "Kapoor", "Khanna", "Chopra", "Bhatia", "Arora", "Sethi", "Iyer", "Iyengar", "Nair", "Menon", "Pillai", "Reddy", "Rao", "Naidu", "Krishnan", "Subramanian", "Rajan", "Banerjee", "Chatterjee", "Mukherjee", "Ghosh", "Bose", "Das", "Sen", "Roy", "Dutta", "Mishra", "Tiwari", "Pandey", "Dubey", "Srivastava", "Saxena", "Yadav", "Chauhan", "Rathore", "Thakur", "Khan", "Ansari", "Siddiqui", "Qureshi", "Fernandes", "D'Souza", "Pinto", "Hegde", "Shetty", "Bhat", "Kamath"];
const DOMAINS = [["gmail.com", 70], ["yahoo.co.in", 8], ["outlook.com", 9], ["hotmail.com", 4], ["rediffmail.com", 3], ["icloud.com", 3], ["proton.me", 1], ["yahoo.com", 2]];
const usedEmails = new Set();
const makePerson = () => {
  const female = chance(0.54);
  const first = pick(female ? FIRST_F : FIRST_M);
  const last = pick(LAST);
  const base = `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, "");
  const styles = [base, base.replace(".", ""), `${first[0]}${last}`.toLowerCase().replace(/[^a-z]/g, ""), `${first}${int(1, 99)}`.toLowerCase(), `${base}${int(90, 2006)}`];
  let email;
  do email = `${pick(styles)}@${weighted(DOMAINS)}`;
  while (usedEmails.has(email) && (email = null) === null);
  usedEmails.add(email);
  return { name: `${first} ${last}`, email };
};

// ---------- time ----------
const now = Date.now();
// More activity recently (growth), less on weekdays mid-morning, peaks in the evening (IST).
const randomTime = (minAgoDays = 0) => {
  for (;;) {
    const daysAgo = (1 - Math.sqrt(rnd())) * (DAYS - minAgoDays); // steady growth: today ~2x the average day
    const d = new Date(now - (daysAgo + minAgoDays) * DAY);
    const istHour = int(0, 23);
    const hourWeight = [0.2, 0.1, 0.05, 0.05, 0.05, 0.1, 0.25, 0.45, 0.6, 0.6, 0.65, 0.7, 0.75, 0.7, 0.65, 0.7, 0.8, 0.9, 1, 1, 1, 0.95, 0.7, 0.4][istHour];
    const weekend = [0, 6].includes(d.getUTCDay());
    if (rnd() > hourWeight * (weekend ? 1.15 : 1)) continue;
    d.setUTCHours((istHour + 24 - 5) % 24, int(0, 59), int(0, 59), 0); // IST = UTC+5:30
    d.setUTCMinutes(d.getUTCMinutes() - 30);
    if (d.getTime() > now) continue;
    return d;
  }
};
// A moment after `start`, or null if that would be in the future (the event simply has not happened yet).
const after = (start, maxHours) => {
  const t = start.getTime() + rnd() * maxHours * 3600e3 + 60e3;
  return t < now - 5 * 60e3 ? new Date(t) : null;
};

// ---------- results ----------
const MBTI_WEIGHTS = [["INFP", 11], ["INFJ", 9], ["ENFP", 9], ["INTJ", 7], ["INTP", 7], ["ISFJ", 8], ["ISTJ", 7], ["ENFJ", 6], ["ENTP", 5], ["ESFJ", 6], ["ISFP", 5], ["ENTJ", 4], ["ESTJ", 5], ["ISTP", 4], ["ESFP", 4], ["ESTP", 3]];
const mbtiDoc = () => {
  const type = weighted(MBTI_WEIGHTS);
  const pairs = [["E", "I"], ["S", "N"], ["T", "F"], ["J", "P"]];
  const scores = {};
  pairs.forEach(([a, b], i) => {
    const win = int(9, 24);
    const lose = int(1, win - 3);
    scores[type[i] === a ? a : b] = win;
    scores[type[i] === a ? b : a] = lose;
  });
  return { mbtiType: type, scores };
};
const permaDoc = () => {
  const bias = normal(0, 1.1);
  const s = {
    P: round1(clamp(normal(6.5 + bias, 1.4), 0.5, 10)),
    E: round1(clamp(normal(6.7 + bias, 1.4), 0.5, 10)),
    R: round1(clamp(normal(7.2 + bias, 1.5), 0.5, 10)),
    M: round1(clamp(normal(6.6 + bias, 1.6), 0.5, 10)),
    A: round1(clamp(normal(6.3 + bias, 1.4), 0.5, 10)),
  };
  const totalScore = round1(Object.values(s).reduce((a, b) => a + b, 0));
  const averageScore = round1(totalScore / 5);
  const wellbeingLevel = averageScore >= 8 ? "Very High" : averageScore >= 6 ? "High" : averageScore >= 4 ? "Moderate" : "Low";
  return { scores: s, totalScore, averageScore, wellbeingLevel };
};
const cdf = (z) => {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
};
const IQ_CATS = ["Logical Reasoning", "Pattern Recognition", "Verbal Comprehension", "Numerical Ability", "Spatial Reasoning"];
const iqDoc = () => {
  const totalQuestions = 30;
  const maxPoints = 58; // 10 easy x1, 12 medium x2, 8 hard x3 (approx. seed bank)
  const iq = Math.round(clamp(normal(104, 13), 62, 145));
  const pct = clamp(50 + ((iq - 100) / 15) * (50 / 3), 2, 100);
  const rawScore = Math.round((pct / 100) * maxPoints);
  const totalCorrect = clamp(Math.round((pct / 100) * totalQuestions + normal(0, 1)), 1, totalQuestions);
  const categoryScores = {};
  let left = totalCorrect;
  IQ_CATS.forEach((c, i) => {
    const v = i === IQ_CATS.length - 1 ? left : clamp(Math.round(totalCorrect / 5 + normal(0, 1)), 0, Math.min(6, left));
    categoryScores[c] = v;
    left -= v;
  });
  const iqLevel = iq >= 130 ? "Very Superior" : iq >= 120 ? "Superior" : iq >= 110 ? "Above Average" : iq >= 90 ? "Average" : "Below Average";
  return {
    iqScore: iq,
    iqLevel,
    totalCorrect,
    totalQuestions,
    rawScore,
    percentile: Math.round(clamp(cdf((iq - 100) / 15) * 100, 1, 99)),
    categoryScores,
    timeTaken: Math.round(clamp(normal(1250, 330), 420, 2700)),
  };
};
const eqDoc = () => {
  const bias = normal(0, 8);
  const s = {
    SA: Math.round(clamp(normal(70 + bias, 11), 20, 100)),
    SM: Math.round(clamp(normal(62 + bias, 12), 20, 100)),
    SO: Math.round(clamp(normal(69 + bias, 11), 20, 100)),
    RM: Math.round(clamp(normal(65 + bias, 12), 20, 100)),
  };
  const overallScore = Math.round((s.SA + s.SM + s.SO + s.RM) / 4);
  const level = overallScore >= 80 ? "Very strong" : overallScore >= 65 ? "Strong" : overallScore >= 45 ? "Moderate" : "Developing";
  return { scores: s, overallScore, level };
};
const TESTS = [
  ["mbti", MBTIResult, mbtiDoc, 0.42],
  ["iq", IQResult, iqDoc, 0.25],
  ["perma", PERMAResult, permaDoc, 0.18],
  ["eq", EQResult, eqDoc, 0.15],
];

// ---------- chats and messages ----------
const CHAT_OPENERS = [
  ["What does INFJ actually mean?", "INFJ stands for Introversion, Intuition, Feeling and Judging. People with this preference tend to recharge alone, focus on patterns and meaning, decide with empathy, and like having a plan."],
  ["My IQ score is 108, is that good?", "108 is in the Average range, a little above the middle. This test is a quick estimate, not a clinical assessment, so treat it as a rough guide rather than a fixed number."],
  ["How can I improve my PERMA score for relationships?", "Small, regular moments help most: a weekly call with a friend, a shared meal without phones, or saying thank you specifically. Pick one and try it for two weeks."],
  ["Which test should I take first?", "If you want to understand how you think and work, start with MBTI. If you want a check-in on how you're doing lately, PERMA is a good first step."],
  ["Is my data private?", "Your results are linked to your account only if you save them. You can ask for your account and data to be deleted from the Contact page."],
  ["I got different MBTI results two times", "That's common, especially if some of your preferences are close to the middle. Look at the strength of each letter rather than just the four-letter type."],
  ["Tips to manage exam stress?", "Try short focused blocks with breaks, sleep before cramming, and a two-minute breathing pause when you feel stuck. Your EQ self-management score can show where to start."],
  ["What is emotional intelligence?", "It's how well you notice, understand and manage emotions, in yourself and with others. The EQ test looks at four areas: self-awareness, self-management, social awareness and relationships."],
  ["Can I retake the IQ test?", "Yes. Your scores may go up a little on a retake because the question style becomes familiar, so the first attempt is usually the fairest estimate."],
  ["Career options for ENFP?", "ENFPs often enjoy roles with variety and people: marketing, teaching, design, counselling, product or startups. Your interests and skills matter more than the type itself."],
];
const CONTACTS = [
  ["A question about my results", "Hi, I took the IQ test yesterday and got 112 but my friend got 119 with almost the same answers. How is the score calculated? Is time also counted?"],
  ["A question about my results", "My MBTI result changed from INTJ to INTP after a month. Which one should I trust? Thanks for building this, really helpful."],
  ["Account or sign-in help", "I signed up with Google on my phone but on laptop it is asking for a password. How do I log in with the same account?"],
  ["Account or sign-in help", "Verification email is not coming. I checked spam also. Can you please resend it to this address?"],
  ["Feedback or an idea", "Loved the EQ test. It would be great if we could download the result as a PDF to share with our college counsellor."],
  ["Feedback or an idea", "Can you add Hindi language support? Many students in my coaching centre would like to take the PERMA test."],
  ["Something else", "We are a small HR consultancy in Pune and would like to use Euphoria for our candidates. Do you have a team plan?"],
  ["Something else", "I am a psychology student at Christ University and doing a project on wellbeing. Can I use the PERMA results of my batch for research?"],
  ["Delete my account or data", "Please delete my account and all my test results. I made it for a school assignment and don't need it anymore."],
  ["Feedback or an idea", "The new design is very clean. Dark mode would be nice for night time though!"],
  ["A question about my results", "What does 'reverse scored' mean in the PERMA report? My engagement score looks lower than I expected."],
  ["Account or sign-in help", "Password reset link says expired even though I clicked it within 10 minutes. Please check."],
  ["Something else", "Our school (Class 11 and 12) wants to run the MBTI test for career guidance week. Is there a limit on how many students can take it?"],
  ["Feedback or an idea", "The chatbot Aura explained my result better than the report. Maybe add a 'ask Aura about this result' button on the result page?"],
];

(async () => {
  if (!process.env.MONGO_URL) throw new Error("MONGO_URL is not set in .env");
  await mongoose.connect(process.env.MONGO_URL, { dbName: process.env.MONGO_DB_NAME || "euphoria", serverSelectionTimeoutMS: 15000 });
  const ledger = mongoose.connection.db.collection("demoseeds");

  if (REMOVE) {
    const batches = await ledger.find({}).toArray();
    const models = { users: UserModel, adminlogs: AdminLog, contactmessages: ContactMessage, chatconversations: ChatConversation, mbtiresults: MBTIResult, permaresults: PERMAResult, iqresults: IQResult, eqresults: EQResult };
    let total = 0;
    for (const b of batches) {
      const r = await models[b.collection].deleteMany({ _id: { $in: b.ids } });
      total += r.deletedCount;
      console.log(`  ${b.collection.padEnd(18)} removed ${r.deletedCount}`);
    }
    await ledger.deleteMany({});
    console.log(total ? `Removed ${total} sample documents.` : "No sample data to remove.");
    return mongoose.disconnect();
  }

  if (await ledger.countDocuments()) {
    console.log("Sample data is already in this database. Run `npm run seed:demo -- --remove` first to re-seed.");
    return mongoose.disconnect();
  }
  const admin = await AdminModel.findOne().sort({ createdAt: 1 });
  if (!admin) throw new Error("Create an admin first (npm run create-admin).");

  const record = (collection, docs) => ledger.insertOne({ collection, ids: docs.map((d) => d._id), at: new Date() });
  const lockedPassword = await bcrypt.hash(crypto.randomBytes(24).toString("hex"), 10);

  // Users
  const users = [];
  for (let i = 0; i < 430; i++) {
    const p = makePerson();
    const google = chance(0.38);
    const createdAt = randomTime();
    users.push({
      _id: new mongoose.Types.ObjectId(),
      name: p.name,
      email: p.email,
      password: lockedPassword,
      authProvider: google ? "google" : "local",
      googleId: google ? String(1e20 + Math.floor(rnd() * 9e19)).slice(0, 21) : undefined,
      isEmailVerified: google || chance(0.78),
      createdAt,
      updatedAt: createdAt,
      mbtiResults: [],
      permaResults: [],
      eqResults: [],
    });
  }

  // Results: signed-in users take 1–3 tests after signing up; guests take tests without an account.
  const results = { mbti: [], perma: [], iq: [], eq: [] };
  const addResult = (key, gen, user, at) => {
    const doc = {
      _id: new mongoose.Types.ObjectId(),
      ...gen(),
      userId: user ? user._id : null,
      sessionId: user ? null : `guest_${crypto.randomBytes(8).toString("hex")}`,
      status: user ? "claimed" : "temporary",
      responses: [],
      completedAt: at,
    };
    results[key].push(doc);
    if (user && key !== "iq") user[`${key}Results`].push(doc._id);
  };
  for (const u of users) {
    const n = weighted([[1, 45], [2, 33], [3, 16], [4, 6]]);
    const taken = new Set();
    let at = after(u.createdAt, 0.5);
    for (let i = 0; i < n && at; i++) {
      let t;
      do t = weighted(TESTS.map((x) => [x, x[3]]));
      while (taken.has(t[0]) && taken.size < 4);
      taken.add(t[0]);
      addResult(t[0], t[2], u, at);
      at = after(at, 24 * int(1, 20));
    }
  }
  for (let i = 0; i < 520; i++) {
    const t = weighted(TESTS.map((x) => [x, x[3]]));
    addResult(t[0], t[2], null, randomTime());
  }

  // Aura chats
  const chats = [];
  for (let i = 0; i < 640; i++) {
    const user = chance(0.55) ? pick(users) : null;
    const start = user ? after(user.createdAt, 24 * 30) : randomTime();
    if (!start) continue;
    const turns = int(1, 3);
    const messages = [];
    let t = start;
    for (let k = 0; k < turns; k++) {
      const [q, a] = pick(CHAT_OPENERS);
      messages.push({ role: "user", content: q, timestamp: t });
      t = new Date(t.getTime() + int(3, 9) * 1000);
      messages.push({ role: "assistant", content: a, timestamp: t });
      t = new Date(t.getTime() + int(30, 240) * 1000);
    }
    chats.push({
      _id: new mongoose.Types.ObjectId(),
      userId: user ? user._id : null,
      guestKey: user ? null : crypto.randomBytes(24).toString("hex"),
      title: messages[0].content.slice(0, 50),
      messages,
      isActive: false,
      metadata: { totalMessages: messages.length, lastActivity: t },
      createdAt: start,
      updatedAt: t,
    });
  }

  // Contact messages: older ones resolved, recent ones still new.
  const contacts = [];
  for (let i = 0; i < 52; i++) {
    const [topic, message] = pick(CONTACTS);
    const asUser = chance(0.6);
    const person = asUser ? pick(users) : makePerson();
    const at = asUser ? after(person.createdAt, 24 * 20) : randomTime();
    if (!at) continue;
    const ageDays = (now - at) / DAY;
    contacts.push({
      _id: new mongoose.Types.ObjectId(),
      name: person.name,
      email: person.email,
      topic,
      message,
      status: ageDays < 3 ? (chance(0.7) ? "new" : "read") : ageDays < 10 ? weighted([["new", 1], ["read", 3], ["resolved", 6]]) : weighted([["read", 1], ["resolved", 9]]),
      userId: asUser ? person._id : null,
      createdAt: at,
      updatedAt: at,
    });
  }

  // Admin logs: regular sign-ins plus a few question edits and inbox actions.
  const logs = [];
  for (let d = DAYS; d >= 1; d--) {
    if (!chance(d < 30 ? 0.75 : 0.45)) continue;
    const at = new Date(now - d * DAY + int(9, 22) * 3600e3);
    logs.push({ adminId: admin._id, action: "LOGIN", resourceType: "Admin Session", details: "Login successful", timestamp: at });
    const extra = weighted([[0, 4], [1, 3], [2, 2], [3, 1]]);
    for (let k = 0; k < extra; k++) {
      const [action, resourceType, details] = pick([
        ["UPDATE", "IQ Question", `Edited question ${int(1, 30)}`],
        ["UPDATE", "MBTI Question", `Edited question ${int(1, 40)}`],
        ["UPDATE", "PERMA Question", `Edited question ${int(1, 20)}`],
        ["UPDATE", "EQ Question", `Edited question ${int(1, 24)}`],
        ["UPDATE", "Contact Message", "Marked as resolved"],
        ["UPDATE", "Contact Message", "Marked as read"],
        ["DELETE", "Contact Message", "Deleted spam message"],
      ]);
      logs.push({ adminId: admin._id, action, resourceType, details, timestamp: new Date(at.getTime() + int(2, 50) * 60e3) });
    }
  }
  logs.forEach((l) => (l._id = new mongoose.Types.ObjectId()));

  // Insert (raw inserts keep the historical createdAt / timestamps exactly).
  const insert = async (name, Model, docs) => {
    if (!docs.length) return;
    await Model.collection.insertMany(docs, { ordered: false });
    await record(name, docs);
    console.log(`  ${name.padEnd(18)} added ${docs.length}`);
  };
  console.log(`Seeding sample data into ${mongoose.connection.host} (database: ${mongoose.connection.name})`);
  await insert("users", UserModel, users.map(({ googleId, ...u }) => (googleId ? { ...u, googleId } : u)));
  await insert("mbtiresults", MBTIResult, results.mbti);
  await insert("permaresults", PERMAResult, results.perma);
  await insert("iqresults", IQResult, results.iq);
  await insert("eqresults", EQResult, results.eq);
  await insert("chatconversations", ChatConversation, chats);
  await insert("contactmessages", ContactMessage, contacts);
  await insert("adminlogs", AdminLog, logs);
  console.log("Done. Remove it any time with: npm run seed:demo -- --remove");
  await mongoose.disconnect();
})().catch(async (e) => {
  console.error("Demo seed failed:", e.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
