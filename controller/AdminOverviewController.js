/*
  Data for the admin dashboard and the admin's own profile.

  GET  /api/admin/overview?days=30&tz=Asia/Kolkata
  PUT  /api/admin/profile   { username, email }
  PUT  /api/admin/password  { currentPassword, newPassword }
*/
const bcrypt = require("bcryptjs");
const AdminModel = require("../models/AdminModel");
const AdminLog = require("../models/AdminLog");
const UserModel = require("../models/UserModel");
const ContactMessage = require("../models/ContactMessage");
const ChatConversation = require("../models/ChatConversation");
const MBTIModel = require("../models/MBTIModel");
const PERMAModel = require("../models/PERMAModel");
const IQModel = require("../models/IQModel");
const EQModel = require("../models/EQModel");
const MBTIResult = require("../models/MBTIResult");
const PERMAResult = require("../models/PERMAResult");
const IQResult = require("../models/IQResult");
const EQResult = require("../models/EQResult");
const { logAdminAction } = require("./AdminController");

const TESTS = { mbti: MBTIResult, perma: PERMAResult, iq: IQResult, eq: EQResult };
const DAY = 24 * 60 * 60 * 1000;

const validTz = (tz) => {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
};

// Counts per calendar day (in the admin's time zone) since `from`.
const perDay = (Model, field, from, tz, match = {}) =>
  Model.aggregate([
    { $match: { ...match, [field]: { $gte: from } } },
    { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: `$${field}`, timezone: tz } }, n: { $sum: 1 } } },
  ]).then((rows) => Object.fromEntries(rows.map((r) => [r._id, r.n])));

const countBy = (Model, field, match = {}) =>
  Model.aggregate([{ $match: match }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }]).then((rows) =>
    Object.fromEntries(rows.filter((r) => r._id != null).map((r) => [r._id, r.n]))
  );

const averages = (Model, fields, match = {}) =>
  Model.aggregate([
    { $match: match },
    { $group: { _id: null, n: { $sum: 1 }, ...Object.fromEntries(fields.map((f) => [f.replace(/\./g, "_"), { $avg: `$${f}` }])) } },
  ]).then(([r]) => r || { n: 0 });

const round = (v, d = 1) => (typeof v === "number" ? Math.round(v * 10 ** d) / 10 ** d : null);

exports.getOverview = async (req, res) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 7), 365);
    const tz = validTz(String(req.query.tz || "UTC"));
    const now = new Date();
    const from = new Date(now.getTime() - days * DAY);
    const prevFrom = new Date(from.getTime() - days * DAY);
    const inRange = { $gte: from };
    const inPrev = { $gte: prevFrom, $lt: from };

    const [
      usersTotal, usersNew, usersPrev, usersVerified, usersByProvider,
      questions, testTotals, testsNew, testsPrev, claimed,
      contactByStatus, chatsTotal, chatsNew, chatMessages,
      signupSeries, testSeries,
      mbtiTypes, permaAvg, permaLevels, iqAvg, iqLevels, iqScores, eqAvg, eqLevels,
      recentResults, recentUsers, recentContact, recentLogs,
    ] = await Promise.all([
      UserModel.countDocuments(),
      UserModel.countDocuments({ createdAt: inRange }),
      UserModel.countDocuments({ createdAt: inPrev }),
      UserModel.countDocuments({ isEmailVerified: true }),
      countBy(UserModel, "authProvider"),
      Promise.all([MBTIModel, PERMAModel, IQModel, EQModel].map((M) => M.countDocuments())),
      Promise.all(Object.values(TESTS).map((M) => M.countDocuments())),
      Promise.all(Object.values(TESTS).map((M) => M.countDocuments({ completedAt: inRange }))),
      Promise.all(Object.values(TESTS).map((M) => M.countDocuments({ completedAt: inPrev }))),
      Promise.all(Object.values(TESTS).map((M) => M.countDocuments({ status: "claimed" }))),
      countBy(ContactMessage, "status"),
      ChatConversation.countDocuments(),
      ChatConversation.countDocuments({ createdAt: inRange }),
      ChatConversation.aggregate([
        { $match: { createdAt: inRange } },
        { $group: { _id: null, n: { $sum: { $size: { $ifNull: ["$messages", []] } } } } },
      ]).then(([r]) => r?.n || 0),
      perDay(UserModel, "createdAt", from, tz),
      Promise.all(Object.values(TESTS).map((M) => perDay(M, "completedAt", from, tz))),
      countBy(MBTIResult, "mbtiType"),
      averages(PERMAResult, ["scores.P", "scores.E", "scores.R", "scores.M", "scores.A", "averageScore"]),
      countBy(PERMAResult, "wellbeingLevel"),
      averages(IQResult, ["iqScore", "percentile", "timeTaken"]),
      countBy(IQResult, "iqLevel"),
      IQResult.aggregate([
        { $match: { iqScore: { $type: "number" } } },
        { $bucket: { groupBy: "$iqScore", boundaries: [0, 70, 85, 100, 115, 130, 1000], default: "other", output: { n: { $sum: 1 } } } },
      ]),
      averages(EQResult, ["scores.SA", "scores.SM", "scores.SO", "scores.RM", "overallScore"]),
      countBy(EQResult, "level"),
      Promise.all(
        Object.entries(TESTS).map(([test, M]) =>
          M.find({}, "userId status completedAt mbtiType averageScore wellbeingLevel iqScore iqLevel overallScore level")
            .sort({ completedAt: -1 })
            .limit(6)
            .populate("userId", "name")
            .lean()
            .then((rows) => rows.map((r) => ({ ...r, test })))
        )
      ),
      UserModel.find({}, "name email authProvider isEmailVerified createdAt").sort({ createdAt: -1 }).limit(6).lean(),
      ContactMessage.find({}, "name topic message status createdAt").sort({ createdAt: -1 }).limit(5).lean(),
      AdminLog.find({}).sort({ timestamp: -1 }).limit(8).populate("adminId", "username").lean(),
    ]);

    // Fill every day in the range so charts have no gaps.
    const keys = [];
    const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
    for (let i = days - 1; i >= 0; i--) keys.push(fmt.format(new Date(now.getTime() - i * DAY)));
    const names = Object.keys(TESTS);
    const series = keys.map((date, i) => ({
      date,
      signups: signupSeries[date] || 0,
      ...Object.fromEntries(names.map((t, j) => [t, testSeries[j][date] || 0])),
    }));

    const sum = (a) => a.reduce((x, y) => x + y, 0);
    const per = (arr) => Object.fromEntries(names.map((t, i) => [t, arr[i]]));
    const resultSummary = (r) => {
      if (r.test === "mbti") return r.mbtiType;
      if (r.test === "perma") return r.averageScore != null ? `${round(r.averageScore)}/10 · ${r.wellbeingLevel || ""}`.trim() : r.wellbeingLevel;
      if (r.test === "iq") return r.iqScore != null ? `IQ ${r.iqScore} · ${r.iqLevel || ""}` : r.iqLevel;
      return r.overallScore != null ? `${Math.round(r.overallScore)}/100 · ${r.level || ""}` : r.level;
    };

    const letters = { E: 0, I: 0, S: 0, N: 0, T: 0, F: 0, J: 0, P: 0 };
    for (const [type, n] of Object.entries(mbtiTypes)) {
      if (/^[EI][SN][TF][JP]$/.test(type)) for (const ch of type) letters[ch] += n;
    }

    res.json({
      success: true,
      data: {
        range: { days, tz, from, to: now },
        kpis: {
          users: { total: usersTotal, current: usersNew, previous: usersPrev, verified: usersVerified, byProvider: usersByProvider },
          tests: { total: sum(testTotals), current: sum(testsNew), previous: sum(testsPrev), claimed: sum(claimed) },
          contact: { new: contactByStatus.new || 0, read: contactByStatus.read || 0, resolved: contactByStatus.resolved || 0 },
          chat: { total: chatsTotal, current: chatsNew, messages: chatMessages },
          questions: { total: sum(questions), byTest: per(questions) },
        },
        byTest: Object.fromEntries(
          names.map((t, i) => [t, { total: testTotals[i], current: testsNew[i], previous: testsPrev[i], claimed: claimed[i] }])
        ),
        series,
        mbti: { types: mbtiTypes, letters },
        perma: {
          count: permaAvg.n,
          average: round(permaAvg.averageScore),
          dimensions: { P: round(permaAvg.scores_P), E: round(permaAvg.scores_E), R: round(permaAvg.scores_R), M: round(permaAvg.scores_M), A: round(permaAvg.scores_A) },
          levels: permaLevels,
        },
        iq: {
          count: iqAvg.n,
          average: round(iqAvg.iqScore, 0),
          percentile: round(iqAvg.percentile, 0),
          avgTimeSec: round(iqAvg.timeTaken, 0),
          levels: iqLevels,
          histogram: iqScores.filter((b) => b._id !== "other").map((b) => ({ from: b._id, n: b.n })),
        },
        eq: {
          count: eqAvg.n,
          average: round(eqAvg.overallScore, 0),
          dimensions: { SA: round(eqAvg.scores_SA, 0), SM: round(eqAvg.scores_SM, 0), SO: round(eqAvg.scores_SO, 0), RM: round(eqAvg.scores_RM, 0) },
          levels: eqLevels,
        },
        recent: {
          results: recentResults
            .flat()
            .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt))
            .slice(0, 8)
            .map((r) => ({
              id: r._id,
              test: r.test,
              who: r.userId?.name || null,
              guest: !r.userId,
              status: r.status,
              summary: resultSummary(r),
              at: r.completedAt,
            })),
          users: recentUsers.map((u) => ({ id: u._id, name: u.name, email: u.email, provider: u.authProvider, verified: u.isEmailVerified, at: u.createdAt })),
          contact: recentContact.map((m) => ({ id: m._id, name: m.name, topic: m.topic, preview: String(m.message || "").slice(0, 120), status: m.status, at: m.createdAt })),
          logs: recentLogs.map((l) => ({ id: l._id, admin: l.adminId?.username || "admin", action: l.action, resource: l.resourceType, details: l.details, at: l.timestamp })),
        },
      },
    });
  } catch (error) {
    console.error("Error building admin overview:", error);
    res.status(500).json({ success: false, message: "Couldn't load the dashboard", error: error.message });
  }
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;

exports.updateProfile = async (req, res) => {
  try {
    const username = typeof req.body.username === "string" ? req.body.username.trim() : "";
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!USERNAME_RE.test(username)) {
      return res.status(400).json({ success: false, message: "Username must be 3–32 characters: letters, numbers, dots, dashes or underscores." });
    }
    if (!EMAIL_RE.test(email)) return res.status(400).json({ success: false, message: "Enter a valid email address." });

    const clash = await AdminModel.findOne({ _id: { $ne: req.admin._id }, $or: [{ username }, { email }] }).lean();
    if (clash) {
      return res.status(409).json({ success: false, message: clash.email === email ? "Another admin already uses this email." : "That username is taken." });
    }

    const admin = await AdminModel.findByIdAndUpdate(req.admin._id, { username, email }, { new: true }).select("-password");
    await logAdminAction(req.admin._id, "UPDATE", "PROFILE", String(req.admin._id), "Updated name or email", req.ip);
    res.json({ success: true, message: "Profile saved", data: admin });
  } catch (error) {
    console.error("Error updating admin profile:", error);
    res.status(500).json({ success: false, message: "Couldn't save your profile", error: error.message });
  }
};

exports.updatePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (typeof currentPassword !== "string" || typeof newPassword !== "string" || !currentPassword) {
      return res.status(400).json({ success: false, message: "Enter your current password and a new one." });
    }
    if (newPassword.length < 10 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      return res.status(400).json({ success: false, message: "Use at least 10 characters with a letter and a number." });
    }
    const admin = await AdminModel.findById(req.admin._id);
    if (!admin || !(await bcrypt.compare(currentPassword, admin.password))) {
      return res.status(400).json({ success: false, message: "Your current password isn't right." });
    }
    if (await bcrypt.compare(newPassword, admin.password)) {
      return res.status(400).json({ success: false, message: "Choose a password you haven't used here before." });
    }
    admin.password = await bcrypt.hash(newPassword, 12);
    await admin.save();
    await logAdminAction(req.admin._id, "UPDATE", "PASSWORD", String(req.admin._id), "Changed password", req.ip);
    res.json({ success: true, message: "Password changed" });
  } catch (error) {
    console.error("Error changing admin password:", error);
    res.status(500).json({ success: false, message: "Couldn't change your password", error: error.message });
  }
};

/*
  GET /api/admin/activity-logs?page=1&limit=25&type=all|admin|signup|test&test=mbti|perma|iq|eq&q=text&from=YYYY-MM-DD&to=YYYY-MM-DD
  Merges admin actions, sign-ups and test results into one timeline, newest first.
  Each source is read only as far as the requested page needs.
*/
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const RESULT_SUMMARY = {
  mbti: (r) => r.mbtiType,
  perma: (r) => (r.averageScore != null ? `${Math.round(r.averageScore * 10) / 10}/10 · ${r.wellbeingLevel || ""}` : r.wellbeingLevel),
  iq: (r) => (r.iqScore != null ? `IQ ${r.iqScore} · ${r.iqLevel || ""}` : r.iqLevel),
  eq: (r) => (r.overallScore != null ? `${Math.round(r.overallScore)}/100 · ${r.level || ""}` : r.level),
};

exports.getActivity = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 5), 1000);
    const type = ["admin", "signup", "test"].includes(req.query.type) ? req.query.type : "all";
    const testFilter = Object.keys(TESTS).includes(req.query.test) ? req.query.test : null;
    const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
    const range = {};
    if (req.query.from && !isNaN(Date.parse(req.query.from))) range.$gte = new Date(`${req.query.from}T00:00:00`);
    if (req.query.to && !isNaN(Date.parse(req.query.to))) range.$lte = new Date(`${req.query.to}T23:59:59.999`);
    const when = (field) => (Object.keys(range).length ? { [field]: range } : {});
    const need = page * limit;

    let userIds = null;
    let adminIds = null;
    let re = null;
    if (q) {
      re = new RegExp(escapeRe(q), "i");
      userIds = (await UserModel.find({ $or: [{ name: re }, { email: re }] }, "_id").lean()).map((u) => u._id);
      adminIds = (await AdminModel.find({ $or: [{ username: re }, { email: re }] }, "_id").lean()).map((a) => a._id);
    }

    const sources = [];
    if (type === "all" || type === "admin") {
      const match = { ...when("timestamp"), ...(q ? { $or: [{ adminId: { $in: adminIds } }, { details: re }, { resourceType: re }, { action: re }] } : {}) };
      sources.push({
        count: () => AdminLog.countDocuments(match),
        fetch: () =>
          AdminLog.find(match).sort({ timestamp: -1 }).limit(need).populate("adminId", "username email").lean()
            .then((rows) => rows.map((l) => ({
              id: String(l._id), kind: "admin", action: l.action, actor: l.adminId?.username || "admin", email: l.adminId?.email || null,
              title: String(l.resourceType || "").replace(/_/g, " "), details: l.details, ip: l.ipAddress, at: l.timestamp,
            }))),
      });
    }
    if (type === "all" || type === "signup") {
      const match = { ...when("createdAt"), ...(q ? { _id: { $in: userIds } } : {}) };
      sources.push({
        count: () => UserModel.countDocuments(match),
        fetch: () =>
          UserModel.find(match, "name email authProvider isEmailVerified createdAt").sort({ createdAt: -1 }).limit(need).lean()
            .then((rows) => rows.map((u) => ({
              id: String(u._id), kind: "signup", action: "SIGNUP", actor: u.name, email: u.email,
              title: u.authProvider === "google" ? "Signed up with Google" : "Signed up with email",
              details: u.isEmailVerified ? "Email verified" : "Email not verified yet", at: u.createdAt,
            }))),
      });
    }
    if (type === "all" || type === "test") {
      for (const [test, M] of Object.entries(TESTS)) {
        if (testFilter && testFilter !== test) continue;
        const match = { ...when("completedAt"), ...(q ? { userId: { $in: userIds } } : {}) };
        sources.push({
          count: () => M.countDocuments(match),
          fetch: () =>
            M.find(match, "userId status completedAt mbtiType averageScore wellbeingLevel iqScore iqLevel overallScore level")
              .sort({ completedAt: -1 }).limit(need).populate("userId", "name email").lean()
              .then((rows) => rows.map((r) => ({
                id: String(r._id), kind: "test", test, action: "TEST", actor: r.userId?.name || null, email: r.userId?.email || null,
                guest: !r.userId, saved: r.status === "claimed", title: `${test.toUpperCase()} test completed`,
                details: RESULT_SUMMARY[test](r) || null, at: r.completedAt,
              }))),
        });
      }
    }

    const [counts, lists] = await Promise.all([
      Promise.all(sources.map((s) => s.count())),
      Promise.all(sources.map((s) => s.fetch())),
    ]);
    const total = counts.reduce((a, b) => a + b, 0);
    const items = lists.flat().sort((a, b) => new Date(b.at) - new Date(a.at)).slice((page - 1) * limit, page * limit);

    res.json({ success: true, data: items, pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } });
  } catch (error) {
    console.error("Error fetching activity:", error);
    res.status(500).json({ success: false, message: "Couldn't load activity", error: error.message });
  }
};

// PUT /api/admin/avatar  { avatar: "data:image/jpeg;base64,..." | null }
const AVATAR_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
exports.updateAvatar = async (req, res) => {
  try {
    const { avatar } = req.body;
    if (avatar !== null && (typeof avatar !== "string" || !AVATAR_RE.test(avatar))) {
      return res.status(400).json({ success: false, message: "Upload a PNG, JPEG or WebP image." });
    }
    if (avatar && avatar.length > 45000) {
      return res.status(413).json({ success: false, message: "That picture is too large. Try a smaller image." });
    }
    const admin = await AdminModel.findByIdAndUpdate(req.admin._id, { avatar }, { new: true }).select("-password");
    await logAdminAction(req.admin._id, "UPDATE", "PROFILE", String(req.admin._id), avatar ? "Changed profile picture" : "Removed profile picture", req.ip);
    res.json({ success: true, message: avatar ? "Picture updated" : "Picture removed", data: admin });
  } catch (error) {
    console.error("Error updating admin avatar:", error);
    res.status(500).json({ success: false, message: "Couldn't update your picture", error: error.message });
  }
};
