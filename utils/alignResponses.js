/*
  Lines up submitted answers with the question bank by questionId, so the order answers
  arrive in can never change a score. Returns one entry per question, in question order:
  { questionId, [field]: number | null }.

  - field: "answer" (MBTI 1–5, PERMA 0–10) or "selectedAnswer" (IQ option index)
  - allowMissing: IQ allows unanswered questions (time ran out); they come back as null
  Throws an Error with status 400 for missing or invalid answers.
*/
const badRequest = (message) => Object.assign(new Error(message), { status: 400 });

module.exports = function alignResponses(questions, responses, { field, min, max, allowMissing = false }) {
  if (!Array.isArray(responses)) throw badRequest("Responses must be provided as an array");

  const byId = new Map();
  for (const r of responses) {
    if (r && r.questionId != null) byId.set(String(r.questionId), r[field]);
  }
  // Older clients sent answers without IDs, in question order. Accept that only when no IDs are present.
  const useIds = byId.size > 0;

  return questions.map((q, i) => {
    const raw = useIds ? byId.get(String(q._id)) : responses[i]?.[field];
    if (raw === undefined || raw === null || raw === "") {
      if (allowMissing) return { questionId: q._id, [field]: null };
      throw badRequest(`All ${questions.length} questions must be answered`);
    }
    const n = Number(raw);
    const hi = typeof max === "function" ? max(q) : max;
    if (!Number.isInteger(n) || n < min || n > hi) {
      throw badRequest(`Answers must be whole numbers between ${min} and ${hi}`);
    }
    return { questionId: q._id, [field]: n };
  });
};
