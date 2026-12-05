const mongoose = require("mongoose");
const EQModel = require("../models/EQModel");
const EQResult = require("../models/EQResult");
const User = require("../models/UserModel");
const { logAdminAction } = require("./AdminController");

const AREAS = EQModel.AREAS;

const describe = (level) =>
  ({
    "Very strong": "You read and manage emotions with real skill, in yourself and with others.",
    Strong: "You handle emotions well in most situations, with a few areas still worth building.",
    Moderate: "You have a solid base. Focusing on your lowest area will make the biggest difference.",
    Developing: "Emotional skills can be learned. Start with one area and practise small habits.",
  })[level];

const levelFor = (overall) =>
  overall >= 80 ? "Very strong" : overall >= 65 ? "Strong" : overall >= 45 ? "Moderate" : "Developing";

/*
  Scores responses by question ID (not position), so the order answers arrive in never matters.
  responses: [{ questionId, answer }] with answer 1–5. Every question must be answered.
*/
const scoreResponses = async (responses) => {
  if (!Array.isArray(responses)) {
    const e = new Error("Responses must be provided as an array");
    e.status = 400;
    throw e;
  }
  const questions = await EQModel.find().sort({ order: 1 }).lean();
  const byId = new Map(responses.map((r) => [String(r.questionId), Number(r.answer)]));

  const missing = questions.filter((q) => !Number.isInteger(byId.get(String(q._id))));
  if (missing.length) {
    const e = new Error(`All ${questions.length} questions must be answered`);
    e.status = 400;
    throw e;
  }

  const sums = { SA: 0, SM: 0, SO: 0, RM: 0 };
  const counts = { SA: 0, SM: 0, SO: 0, RM: 0 };
  const stored = [];
  for (const q of questions) {
    const answer = byId.get(String(q._id));
    if (answer < 1 || answer > 5) {
      const e = new Error("Answers must be between 1 and 5");
      e.status = 400;
      throw e;
    }
    const value = q.scoreDirection === "-" ? 6 - answer : answer;
    sums[q.area] += value;
    counts[q.area] += 1;
    stored.push({ questionId: q._id, answer });
  }

  // Average 1–5 per area → 0–100.
  const scores = {};
  for (const k of Object.keys(sums)) {
    scores[k] = counts[k] ? Math.round(((sums[k] / counts[k] - 1) / 4) * 100) : 0;
  }
  const areas = Object.keys(scores).filter((k) => counts[k]);
  const overallScore = areas.length ? Math.round(areas.reduce((a, k) => a + scores[k], 0) / areas.length) : 0;
  const level = levelFor(overallScore);
  return { scores, overallScore, level, responses: stored };
};

const summary = (r) => ({
  id: r._id,
  scores: r.scores,
  overallScore: r.overallScore,
  level: r.level,
  description: describe(r.level),
  completedAt: r.completedAt,
});

const fail = (res, error, fallback) =>
  res.status(error.status || 500).json({ success: false, message: error.status ? error.message : fallback });

/* ---------------------------- Questions ---------------------------- */

exports.getAllQuestions = async (req, res) => {
  try {
    const questions = await EQModel.find().sort({ order: 1 }).lean();
    // The area and scoring direction stay on the server so they can't sway answers.
    const data = req.admin ? questions : questions.map((q) => ({ _id: q._id, question: q.question, order: q.order }));
    res.status(200).json({ success: true, data });
  } catch (error) {
    fail(res, error, "Error fetching questions");
  }
};

exports.getAllQuestionsAdmin = async (req, res) => {
  try {
    const questions = await EQModel.find().sort({ order: 1 }).lean();
    res.status(200).json({ success: true, data: questions });
  } catch (error) {
    fail(res, error, "Error fetching questions");
  }
};

exports.addQuestion = async (req, res) => {
  try {
    const { question, area, scoreDirection } = req.body;
    if (!question || !AREAS[area] || !["+", "-"].includes(scoreDirection)) {
      return res.status(400).json({
        success: false,
        message: `question, area (${Object.keys(AREAS).join(", ")}) and scoreDirection (+ or -) are required`,
      });
    }
    const last = await EQModel.findOne().sort({ order: -1 }).lean();
    const created = await EQModel.create({
      question,
      area,
      areaName: AREAS[area],
      scoreDirection,
      order: (last?.order || 0) + 1,
    });
    logAdminAction(req.admin._id, "CREATE", "EQ Question", String(created._id));
    res.status(201).json({ success: true, data: created });
  } catch (error) {
    fail(res, error, "Error adding question");
  }
};

exports.updateQuestion = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: "Invalid question ID" });
    const update = {};
    if (req.body.question) update.question = req.body.question;
    if (req.body.area) {
      if (!AREAS[req.body.area]) return res.status(400).json({ success: false, message: "Invalid area" });
      update.area = req.body.area;
      update.areaName = AREAS[req.body.area];
    }
    if (req.body.scoreDirection) {
      if (!["+", "-"].includes(req.body.scoreDirection)) return res.status(400).json({ success: false, message: "Invalid scoreDirection" });
      update.scoreDirection = req.body.scoreDirection;
    }
    const updated = await EQModel.findByIdAndUpdate(id, update, { new: true, runValidators: true });
    if (!updated) return res.status(404).json({ success: false, message: "Question not found" });
    logAdminAction(req.admin._id, "UPDATE", "EQ Question", id);
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    fail(res, error, "Error updating question");
  }
};

exports.deleteQuestion = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: "Invalid question ID" });
    const deleted = await EQModel.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ success: false, message: "Question not found" });
    logAdminAction(req.admin._id, "DELETE", "EQ Question", id);
    res.status(200).json({ success: true, message: "Question deleted" });
  } catch (error) {
    fail(res, error, "Error deleting question");
  }
};

/* ----------------------------- Taking it ---------------------------- */

exports.submitTest = async (req, res) => {
  try {
    const scored = await scoreResponses(req.body.responses);
    const result = await EQResult.create({ ...scored, userId: req.user._id, status: "claimed" });
    await User.findByIdAndUpdate(req.user._id, { $push: { eqResults: result._id } });
    res.status(200).json({ success: true, message: "EQ test completed", result: summary(result) });
  } catch (error) {
    fail(res, error, "Error processing test submission");
  }
};

exports.submitTestGuest = async (req, res) => {
  try {
    const { sessionId } = req.body;
    if (!sessionId || typeof sessionId !== "string" || sessionId.length > 100) {
      return res.status(400).json({ success: false, message: "Session ID is required" });
    }
    const scored = await scoreResponses(req.body.responses);
    // One pending result per session: replace any earlier unclaimed attempt.
    await EQResult.deleteMany({ sessionId, status: "temporary", userId: null });
    const result = await EQResult.create({ ...scored, sessionId, status: "temporary" });
    res.status(200).json({ success: true, message: "EQ test completed", result: summary(result) });
  } catch (error) {
    fail(res, error, "Error processing test submission");
  }
};

exports.claimTemporaryResult = async (req, res) => {
  try {
    const { sessionId } = req.body;
    if (!sessionId) return res.status(400).json({ success: false, message: "Session ID is required to claim results" });
    const result = await EQResult.findOneAndUpdate(
      { sessionId, status: "temporary", userId: null },
      { userId: req.user._id, status: "claimed" },
      { new: true }
    );
    if (!result) {
      return res.status(404).json({ success: false, message: "No temporary test result found with this session ID" });
    }
    await User.findByIdAndUpdate(req.user._id, { $addToSet: { eqResults: result._id } });
    res.status(200).json({ success: true, message: "Test result linked to your account", result: summary(result) });
  } catch (error) {
    fail(res, error, "Error claiming test result");
  }
};

exports.getUserResults = async (req, res) => {
  try {
    const results = await EQResult.find({ userId: req.user._id, status: "claimed" })
      .sort({ completedAt: -1 })
      .select("-responses")
      .lean();
    res.status(200).json({
      success: true,
      count: results.length,
      data: results.map((r) => ({ ...r, description: describe(r.level) })),
    });
  } catch (error) {
    fail(res, error, "Error fetching results");
  }
};

exports.getResultDetails = async (req, res) => {
  try {
    const { resultId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(resultId)) return res.status(404).json({ success: false, message: "Result not found" });
    const result = await EQResult.findOne({ _id: resultId, userId: req.user._id, status: "claimed" }).lean();
    if (!result) return res.status(404).json({ success: false, message: "Result not found or access denied" });
    res.status(200).json({ success: true, data: { ...result, description: describe(result.level) } });
  } catch (error) {
    fail(res, error, "Error fetching result details");
  }
};

/* ------------------------------- Admin ------------------------------- */

exports.getAllResults = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);
    const [results, total] = await Promise.all([
      EQResult.find({ status: "claimed" })
        .sort({ completedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select("-responses")
        .populate("userId", "name email")
        .lean(),
      EQResult.countDocuments({ status: "claimed" }),
    ]);
    res.status(200).json({ success: true, data: { results, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 } } });
  } catch (error) {
    fail(res, error, "Error fetching results");
  }
};

exports.getAnalytics = async (req, res) => {
  try {
    const [agg] = await EQResult.aggregate([
      { $match: { status: "claimed" } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          overall: { $avg: "$overallScore" },
          SA: { $avg: "$scores.SA" },
          SM: { $avg: "$scores.SM" },
          SO: { $avg: "$scores.SO" },
          RM: { $avg: "$scores.RM" },
        },
      },
    ]);
    const levels = await EQResult.aggregate([{ $match: { status: "claimed" } }, { $group: { _id: "$level", count: { $sum: 1 } } }]);
    res.status(200).json({
      success: true,
      data: {
        totalResults: agg?.total || 0,
        averageOverall: agg ? Math.round(agg.overall) : 0,
        averageByArea: agg ? { SA: Math.round(agg.SA), SM: Math.round(agg.SM), SO: Math.round(agg.SO), RM: Math.round(agg.RM) } : {},
        levels: Object.fromEntries(levels.map((l) => [l._id, l.count])),
      },
    });
  } catch (error) {
    fail(res, error, "Error fetching analytics");
  }
};
