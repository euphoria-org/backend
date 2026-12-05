const mongoose = require("mongoose");

const eqResultSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  sessionId: { type: String, default: null, index: true },
  status: { type: String, enum: ["temporary", "claimed"], default: "temporary" },
  // Each area scored 0–100.
  scores: {
    SA: { type: Number, default: 0 },
    SM: { type: Number, default: 0 },
    SO: { type: Number, default: 0 },
    RM: { type: Number, default: 0 },
  },
  overallScore: { type: Number, default: 0 },
  level: {
    type: String,
    enum: ["Developing", "Moderate", "Strong", "Very strong"],
    default: "Moderate",
  },
  responses: [
    {
      questionId: { type: mongoose.Schema.Types.ObjectId, ref: "EQ" },
      answer: { type: Number, min: 1, max: 5 },
    },
  ],
  completedAt: { type: Date, default: Date.now },
});

eqResultSchema.index({ userId: 1, completedAt: -1 });

module.exports = mongoose.model("EQResult", eqResultSchema);
