const ContactMessage = require("../models/ContactMessage");
const { logAdminAction } = require("./AdminController");

const TOPICS = [
  "A question about my results",
  "Account or sign-in help",
  "Delete my account or data",
  "Feedback or an idea",
  "Something else",
];
const STATUSES = ["new", "read", "resolved"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Simple in-memory limit: 5 messages per IP per hour. Good enough for a single instance.
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const recentByIp = new Map();

const isRateLimited = (ip) => {
  const now = Date.now();
  const hits = (recentByIp.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= MAX_PER_WINDOW) {
    recentByIp.set(ip, hits);
    return true;
  }
  hits.push(now);
  recentByIp.set(ip, hits);
  return false;
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// POST /api/contact (public)
exports.submitContact = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim();
    const topic = String(req.body.topic || "").trim();
    const message = String(req.body.message || "").trim();

    const errors = {};
    if (!name || name.length > 100) errors.name = "Enter your name.";
    if (!EMAIL_RE.test(email) || email.length > 200) errors.email = "Enter a valid email address.";
    if (!TOPICS.includes(topic)) errors.topic = "Choose a topic.";
    if (message.length < 10 || message.length > 5000)
      errors.message = "Message must be between 10 and 5000 characters.";

    if (Object.keys(errors).length) {
      return res.status(400).json({ success: false, message: "Check the highlighted fields.", errors });
    }

    const ip = req.ip || req.headers["x-forwarded-for"] || null;
    if (ip && isRateLimited(ip)) {
      return res.status(429).json({
        success: false,
        message: "You've sent several messages recently. Try again in an hour.",
      });
    }

    const saved = await ContactMessage.create({
      name,
      email,
      topic,
      message,
      ipAddress: ip,
      userId: req.user?._id || null,
    });

    res.status(201).json({
      success: true,
      message: "Message received",
      data: { id: saved._id },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Couldn't save your message. Try again." });
  }
};

// GET /api/contact (admin) ?status=new|read|resolved&search=&page=1&limit=20
exports.listContacts = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);
    const filter = {};

    if (STATUSES.includes(req.query.status)) filter.status = req.query.status;
    if (req.query.search) {
      const re = new RegExp(escapeRegex(String(req.query.search).slice(0, 100)), "i");
      filter.$or = [{ name: re }, { email: re }, { message: re }, { topic: re }];
    }

    const [items, total, counts] = await Promise.all([
      ContactMessage.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select("-ipAddress")
        .lean(),
      ContactMessage.countDocuments(filter),
      ContactMessage.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    ]);

    const byStatus = { new: 0, read: 0, resolved: 0 };
    counts.forEach((c) => (byStatus[c._id] = c.count));

    res.status(200).json({
      success: true,
      data: {
        messages: items,
        counts: byStatus,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Couldn't load contact messages." });
  }
};

// PATCH /api/contact/:id (admin) { status }
exports.updateContactStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: "Status must be new, read or resolved." });
    }
    const updated = await ContactMessage.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    ).select("-ipAddress");
    if (!updated) {
      return res.status(404).json({ success: false, message: "Message not found." });
    }
    logAdminAction(req.admin._id, "UPDATE", "Contact Message", req.params.id, `Status set to ${status}`);
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, message: "Couldn't update the message." });
  }
};

// DELETE /api/contact/:id (admin)
exports.deleteContact = async (req, res) => {
  try {
    const deleted = await ContactMessage.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: "Message not found." });
    }
    logAdminAction(req.admin._id, "DELETE", "Contact Message", req.params.id);
    res.status(200).json({ success: true, message: "Message deleted" });
  } catch (error) {
    res.status(500).json({ success: false, message: "Couldn't delete the message." });
  }
};
