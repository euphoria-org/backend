const nodemailer = require("nodemailer");
const { verificationEmail, welcomeEmail, passwordResetEmail, notificationEmail } = require("./emailTemplates");

/*
  Sends Euphoria's emails over SMTP (Gmail with an app password by default).

  Deliverability (why mail lands in spam, and what this file does about it):
  - The From address must belong to the account that actually sends, or SPF/DKIM/DMARC fail and
    Gmail/Outlook treat the mail as spoofed. So by default we send as
      "Euphoria" <NODEMAIL_EMAIL>
    and only use a custom NODEMAIL_FROM (e.g. noreply@euphoria.fonder.tech) when
    NODEMAIL_FROM_VERIFIED=true — set that only after the address is verified with the provider
    (Gmail "Send mail as", or a provider like Resend/Brevo/SES) and the domain has SPF + DKIM.
  - Message-IDs use the sending domain, every email has a plain-text part, and there are no
    "urgent" priority headers (a common spam signal).
  - If email isn't configured, sending is skipped with a warning instead of failing the request.
*/

// SMTP login. NODEMAIL_USER is only needed when the login is not an email address
// (Resend, for example, uses the username "resend"); otherwise NODEMAIL_EMAIL is used.
const smtpUser = () => process.env.NODEMAIL_USER || process.env.NODEMAIL_EMAIL;
const isConfigured = () => Boolean(smtpUser() && process.env.NODEMAIL_APP_PASSWORD);

const senderAddress = () => {
  const custom = process.env.NODEMAIL_FROM;
  if (custom && String(process.env.NODEMAIL_FROM_VERIFIED).toLowerCase() === "true") return custom;
  return { name: process.env.NODEMAIL_FROM_NAME || "Euphoria", address: process.env.NODEMAIL_EMAIL || smtpUser() };
};
const senderDomain = () => {
  const from = senderAddress();
  const addr = typeof from === "string" ? (from.match(/<([^>]+)>/) || [, from])[1] : from.address;
  return String(addr).split("@")[1] || "localhost";
};

let transporter = null;
const getTransporter = () => {
  if (transporter) return transporter;
  const port = Number(process.env.NODEMAIL_PORT) || 587;
  transporter = nodemailer.createTransport({
    host: process.env.NODEMAIL_HOST || "smtp.gmail.com",
    port,
    secure: port === 465, // 465 = TLS from the start; 587 = STARTTLS (required below)
    requireTLS: port !== 465,
    auth: { user: smtpUser(), pass: process.env.NODEMAIL_APP_PASSWORD },
  });
  return transporter;
};

const send = async (to, { subject, html, text }, { category = "account" } = {}) => {
  if (!isConfigured()) {
    console.warn(`[email] Skipped "${subject}": NODEMAIL_EMAIL (or NODEMAIL_USER) / NODEMAIL_APP_PASSWORD are not set.`);
    return { success: false, skipped: true };
  }
  const result = await getTransporter().sendMail({
    from: senderAddress(),
    to,
    subject,
    html,
    text,
    ...(process.env.NODEMAIL_REPLY_TO ? { replyTo: process.env.NODEMAIL_REPLY_TO } : {}),
    messageId: `<${Date.now()}.${Math.random().toString(36).slice(2)}@${senderDomain()}>`,
    headers: { "X-Entity-Ref-ID": `${category}-${Date.now()}` }, // stops Gmail threading unrelated emails together
  });
  return { success: true, messageId: result.messageId, accepted: result.accepted };
};

exports.isEmailConfigured = isConfigured;

exports.sendVerificationEmail = (email, name, token) => send(email, verificationEmail(name, token), { category: "verify" });

// Sent to new Google sign-ups (no password involved).
exports.sendAccountConfirmationEmail = (email, name) => send(email, welcomeEmail(name), { category: "welcome" });

exports.sendPasswordResetEmail = (email, name, token) => send(email, passwordResetEmail(name, token), { category: "reset" });

exports.sendNotificationEmail = (email, name, subject, message, buttonText = null, buttonUrl = null) =>
  send(email, notificationEmail(name, subject, message, buttonText, buttonUrl), { category: "notice" });
