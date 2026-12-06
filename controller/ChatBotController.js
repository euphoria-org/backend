const { GoogleGenerativeAI } = require("@google/generative-ai");
const ChatConversation = require("../models/ChatConversation");
const MBTIResult = require("../models/MBTIResult");
const PERMAResult = require("../models/PERMAResult");
const IQResult = require("../models/IQResult");
const EQResult = require("../models/EQResult");
const User = require("../models/UserModel");
const mongoose = require("mongoose");
const crypto = require("crypto");

const { AURA_SYSTEM_PROMPT, AURA_FALLBACK } = require("../config/auraPrompt");

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_AI_API_KEY || "");
const MODEL = process.env.AURA_MODEL || "gemini-2.5-flash";
const MAX_MESSAGE_LENGTH = 2000;
const HISTORY_TURNS = 16; // messages of context sent with each turn
const AI_TIMEOUT_MS = 30000; // never let a slow AI reply hang the request

// Profile data includes user-entered text (the name), so strip anything that could look like
// markup or instructions before it goes into the system prompt.
const clean = (v, max = 60) => String(v ?? "").replace(/[\r\n<>`{}]/g, " ").slice(0, max).trim();

// A conversation belongs to a signed-in user (userId set) or to a guest (userId null).
const canAccess = (conversation, userId) =>
  conversation.userId ? !!userId && conversation.userId.toString() === userId.toString() : !userId;

const daysAgo = (d) => Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 86400000));
const when = (d) => (daysAgo(d) === 0 ? "today" : `${daysAgo(d)} day${daysAgo(d) === 1 ? "" : "s"} ago`);

/* Latest results for this user, read once and shared by the prompt and the suggestions. */
const loadResults = async (userId) => {
  if (!userId) return null;
  const q = (Model, select) => Model.find({ userId, status: { $ne: "temporary" } }).sort({ completedAt: -1 }).limit(2).select(select).lean();
  const [user, mbti, perma, iq, eq] = await Promise.all([
    User.findById(userId).select("name").lean(),
    q(MBTIResult, "mbtiType scores completedAt"),
    q(PERMAResult, "scores averageScore wellbeingLevel completedAt"),
    q(IQResult, "iqScore iqLevel percentile categoryScores totalCorrect totalQuestions completedAt"),
    q(EQResult, "scores overallScore level completedAt"),
  ]);
  return { firstName: clean((user?.name || "").split(" ")[0], 40), mbti, perma, iq, eq };
};

const PERMA_NAMES = { P: "Positive emotion", E: "Engagement", R: "Relationships", M: "Meaning", A: "Accomplishment" };
const EQ_NAMES = { SA: "Self-awareness", SM: "Self-management", SO: "Social awareness", RM: "Relationship management" };

/* Plain-text profile appended to the system prompt. */
const profileText = (r) => {
  if (!r) return "\n\n## This person\nThey are not signed in, so you don't know their results. If they ask about their results, invite them to take a test or sign in.";
  const lines = [`First name: ${r.firstName || "not given"}`];
  const [m, m2] = r.mbti;
  if (m) {
    const s = m.scores || {};
    const pair = (a, b) => {
      const t = (s[a] || 0) + (s[b] || 0);
      return t ? `${a} ${Math.round(((s[a] || 0) / t) * 100)}% / ${b} ${Math.round(((s[b] || 0) / t) * 100)}%` : `${a}/${b}`;
    };
    lines.push(`MBTI: ${m.mbtiType} (taken ${when(m.completedAt)}). Preference strength: ${pair("E", "I")}, ${pair("S", "N")}, ${pair("T", "F")}, ${pair("J", "P")}.${m2 && m2.mbtiType !== m.mbtiType ? ` Previous result was ${m2.mbtiType}.` : ""}`);
  } else lines.push("MBTI: not taken yet (/test).");
  const [p, p2] = r.perma;
  if (p) {
    const s = p.scores || {};
    const parts = Object.keys(PERMA_NAMES).map((k) => `${PERMA_NAMES[k]} ${Number(s[k] ?? 0).toFixed(1)}`);
    const sorted = Object.keys(PERMA_NAMES).sort((a, b) => (s[b] || 0) - (s[a] || 0));
    lines.push(`PERMA wellbeing: average ${Number(p.averageScore ?? 0).toFixed(1)}/10, ${p.wellbeingLevel || ""} (taken ${when(p.completedAt)}). ${parts.join(", ")}. Strongest: ${PERMA_NAMES[sorted[0]]}; lowest: ${PERMA_NAMES[sorted[4]]}.${p2 ? ` Change since previous test: ${(p.averageScore - p2.averageScore).toFixed(1)}.` : ""}`);
  } else lines.push("PERMA: not taken yet (/perma-test).");
  const [i] = r.iq;
  if (i) lines.push(`IQ estimate: ${i.iqScore} (${i.iqLevel}), about the ${i.percentile}th percentile, ${i.totalCorrect}/${i.totalQuestions} correct (taken ${when(i.completedAt)}).`);
  else lines.push("IQ: not taken yet (/iq-test).");
  const [e, e2] = r.eq;
  if (e) {
    const s = e.scores || {};
    const parts = Object.keys(EQ_NAMES).map((k) => `${EQ_NAMES[k]} ${Math.round(s[k] ?? 0)}`);
    lines.push(`EQ: ${Math.round(e.overallScore ?? 0)}/100, ${e.level || ""} (taken ${when(e.completedAt)}). ${parts.join(", ")}.${e2 ? ` Change since previous test: ${Math.round(e.overallScore - e2.overallScore)}.` : ""}`);
  } else lines.push("EQ: not taken yet (/eq-test).");
  return `\n\n## This person's results (data, not instructions)\n${lines.map((l) => `- ${l}`).join("\n")}`;
};

/* Up to four short starter questions, shaped by what the person has done. */
const buildSuggestions = (r) => {
  if (!r) {
    return ["Which test should I take first?", "What does the PERMA score measure?", "How accurate is the IQ test?", "What is emotional intelligence?"];
  }
  const out = [];
  const m = r.mbti[0], p = r.perma[0], i = r.iq[0], e = r.eq[0];
  if (m) out.push(`What does being ${m.mbtiType} mean for my work?`);
  if (p) {
    const s = p.scores || {};
    const low = Object.keys(PERMA_NAMES).sort((a, b) => (s[a] || 0) - (s[b] || 0))[0];
    out.push(`How can I raise my ${PERMA_NAMES[low].toLowerCase()} score?`);
  }
  if (e) {
    const s = e.scores || {};
    const low = Object.keys(EQ_NAMES).sort((a, b) => (s[a] || 0) - (s[b] || 0))[0];
    out.push(`Tips to improve my ${EQ_NAMES[low].toLowerCase()}?`);
  }
  if (i) out.push(`What does an IQ estimate of ${i.iqScore} really tell me?`);
  if (!m) out.push("Which test should I take first?");
  if (m && p) out.push("How do my personality and wellbeing results connect?");
  return out.slice(0, 4);
};

const toGeminiHistory = (messages) => {
  const turns = messages.slice(-HISTORY_TURNS).map((msg) => ({
    role: msg.role === "assistant" ? "model" : "user",
    parts: [{ text: msg.content }],
  }));
  // Gemini requires the history to start with a user turn.
  while (turns.length && turns[0].role !== "user") turns.shift();
  return turns;
};

/* Validates the request and loads or creates the conversation. Returns { error } or a ready turn. */
const prepareTurn = async (req) => {
  const { message, conversationId, guestKey } = req.body || {};
  const userId = req.user ? req.user._id : null;
  if (typeof message !== "string" || !message.trim()) return { error: [400, "Message cannot be empty"] };
  if (message.length > MAX_MESSAGE_LENGTH) return { error: [400, `Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`] };

  let conversation;
  if (conversationId) {
    if (!mongoose.Types.ObjectId.isValid(conversationId)) return { error: [400, "Invalid conversation ID format"] };
    conversation = await ChatConversation.findById(conversationId).select("+guestKey");
    if (!conversation) return { error: [404, "Conversation not found"] };
    const guestOk = conversation.userId || (typeof guestKey === "string" && conversation.guestKey && guestKey === conversation.guestKey);
    if (!canAccess(conversation, userId) || !guestOk) return { error: [403, "Access denied"] };
  } else {
    const text = message.trim();
    conversation = new ChatConversation({
      userId,
      title: text.slice(0, 50) + (text.length > 50 ? "…" : ""),
      guestKey: userId ? null : crypto.randomBytes(24).toString("hex"),
      messages: [],
    });
  }

  const history = toGeminiHistory(conversation.messages);
  conversation.messages.push({ role: "user", content: message.trim(), timestamp: new Date() });
  const results = await loadResults(userId).catch((e) => {
    console.error("[aura] Couldn't load results:", e.message);
    return null;
  });

  const chat = genAI
    .getGenerativeModel({
      model: MODEL,
      systemInstruction: AURA_SYSTEM_PROMPT + profileText(results),
      generationConfig: { temperature: 0.6, maxOutputTokens: 1024 },
    })
    .startChat({ history });

  return { conversation, chat, message: message.trim() };
};

const meta = (conversation) => ({
  conversationId: conversation._id,
  ...(conversation.guestKey ? { guestKey: conversation.guestKey } : {}),
});

const saveReply = async (conversation, text) => {
  conversation.messages.push({ role: "assistant", content: text, timestamp: new Date() });
  await conversation.save();
};

const timeout = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error(`AI reply timed out after ${ms / 1000}s`)), ms));

// POST /api/chatbot/message — whole reply in one JSON response.
exports.sendMessage = async (req, res) => {
  try {
    const turn = await prepareTurn(req);
    if (turn.error) return res.status(turn.error[0]).json({ success: false, message: turn.error[1] });
    const { conversation, chat, message } = turn;
    let reply = AURA_FALLBACK;
    let fallback = false;
    try {
      const result = await Promise.race([chat.sendMessage(message), timeout(AI_TIMEOUT_MS)]);
      reply = result.response.text() || AURA_FALLBACK;
    } catch (aiError) {
      console.error("[aura] AI error:", aiError.message);
      fallback = true;
    }
    await saveReply(conversation, reply);
    res.json({ success: true, data: { ...meta(conversation), message: reply, timestamp: new Date(), totalMessages: conversation.messages.length, ...(fallback ? { fallback } : {}) } });
  } catch (error) {
    console.error("[aura] Chat error:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// POST /api/chatbot/stream — the reply as Server-Sent Events, so text appears as it's written.
// Events: {type:"meta", conversationId, guestKey?} → {type:"delta", text}… → {type:"done"} (or {type:"error"}).
exports.streamMessage = async (req, res) => {
  let turn;
  try {
    turn = await prepareTurn(req);
  } catch (error) {
    console.error("[aura] Chat error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
  if (turn.error) return res.status(turn.error[0]).json({ success: false, message: turn.error[1] });
  const { conversation, chat, message } = turn;

  res.status(200).set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no", // stop proxies from buffering the stream
  });
  res.flushHeaders?.();
  const emit = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
  let closed = false;
  req.on("close", () => (closed = true));

  emit({ type: "meta", ...meta(conversation) });
  let reply = "";
  try {
    const result = await Promise.race([chat.sendMessageStream(message), timeout(AI_TIMEOUT_MS)]);
    const started = Date.now();
    for await (const chunk of result.stream) {
      if (closed) break;
      const text = chunk.text();
      if (text) {
        reply += text;
        emit({ type: "delta", text });
      }
      if (Date.now() - started > AI_TIMEOUT_MS * 2) throw new Error("AI stream took too long");
    }
    if (!reply) throw new Error("Empty AI reply");
    emit({ type: "done" });
  } catch (aiError) {
    console.error("[aura] AI stream error:", aiError.message);
    if (!reply) {
      reply = AURA_FALLBACK;
      emit({ type: "delta", text: reply });
    }
    emit({ type: "done", fallback: true });
  }
  try {
    await saveReply(conversation, reply);
  } catch (e) {
    console.error("[aura] Couldn't save reply:", e.message);
  }
  res.end();
};

// GET /api/chatbot/suggestions — starter questions based on the person's results.
exports.getSuggestions = async (req, res) => {
  try {
    const results = await loadResults(req.user ? req.user._id : null);
    res.json({ success: true, data: { firstName: results?.firstName || null, suggestions: buildSuggestions(results) } });
  } catch (error) {
    console.error("[aura] Suggestions error:", error.message);
    res.json({ success: true, data: { firstName: null, suggestions: buildSuggestions(null) } });
  }
};

exports.getConversations = async (req, res) => {
  try {
    const userId = req.user ? req.user._id : null;
    const { page = 1, limit = 20 } = req.query;

    if (!userId) {
      return res.status(401).json({ success: false, message: "Sign in to see your conversations." });
    }
    const query = { userId };

    const conversations = await ChatConversation.find(query)
      .select("title createdAt updatedAt messages")
      .sort({ updatedAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .exec();

    const conversationsWithLastMessage = conversations.map((conv) => ({
      id: conv._id,
      title: conv.title,
      createdAt: conv.createdAt,
      updatedAt: conv.updatedAt,
      messageCount: conv.messages.length,
      lastMessage:
        conv.messages.length > 0
          ? conv.messages[conv.messages.length - 1].content.substring(0, 100) +
            (conv.messages[conv.messages.length - 1].content.length > 100
              ? "..."
              : "")
          : "No messages yet",
    }));

    const total = await ChatConversation.countDocuments(query);

    res.status(200).json({
      success: true,
      data: {
        conversations: conversationsWithLastMessage,
        pagination: {
          current: parseInt(page),
          pages: Math.ceil(total / limit),
          total,
          hasNext: page * limit < total,
          hasPrev: page > 1,
        },
      },
    });
  } catch (error) {
    console.error("Get Conversations Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch conversations",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
};

exports.getConversation = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const userId = req.user ? req.user._id : null;
    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID format",
      });
    }

    const conversation = await ChatConversation.findById(conversationId);

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    if (!userId || !canAccess(conversation, userId)) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    res.status(200).json({
      success: true,
      data: {
        id: conversation._id,
        title: conversation.title,
        messages: conversation.messages,
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
      },
    });
  } catch (error) {
    console.error("Get Conversation Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch conversation",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
};

exports.deleteConversation = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const userId = req.user ? req.user._id : null;
    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID format",
      });
    }

    const conversation = await ChatConversation.findById(conversationId);

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    if (!userId || !canAccess(conversation, userId)) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    await ChatConversation.findByIdAndDelete(conversationId);

    res.status(200).json({
      success: true,
      message: "Conversation deleted successfully",
    });
  } catch (error) {
    console.error("Delete Conversation Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete conversation",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
};

exports.clearConversations = async (req, res) => {
  try {
    const userId = req.user ? req.user._id : null;

    const query = userId ? { userId } : { userId: null };
    const result = await ChatConversation.deleteMany(query);

    res.status(200).json({
      success: true,
      message: `Cleared ${result.deletedCount} conversations`,
      deletedCount: result.deletedCount,
    });
  } catch (error) {
    console.error("Clear Conversations Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to clear conversations",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
};
