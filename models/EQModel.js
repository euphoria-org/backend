const mongoose = require("mongoose");

// Emotional intelligence questions. Answered on a 1–5 agreement scale.
// Four areas (Goleman-style model): self-awareness, self-management,
// social awareness and relationship management.
const AREAS = {
  SA: "Self-awareness",
  SM: "Self-management",
  SO: "Social awareness",
  RM: "Relationship management",
};

const eqSchema = new mongoose.Schema({
  question: { type: String, required: true, trim: true },
  area: { type: String, required: true, enum: Object.keys(AREAS) },
  areaName: { type: String, required: true, enum: Object.values(AREAS) },
  // "+" agreeing shows more EQ; "-" reverse-scored (agreeing shows less).
  scoreDirection: { type: String, required: true, enum: ["+", "-"] },
  order: { type: Number, required: true },
});

const EQModel = mongoose.model("EQ", eqSchema);
EQModel.AREAS = AREAS;

module.exports = EQModel;
