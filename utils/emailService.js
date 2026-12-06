const nodemailer = require("nodemailer");
const { verificationEmail, welcomeEmail, passwordResetEmail, notificationEmail } = require("./emailTemplates");

/*
  Sends Euphoria's emails.

  Two ways to send, picked automatically:
  - Resend's HTTPS API (port 443) when the provider is Resend (NODEMAIL_HOST=smtp.resend.com or
    RESEND_API_KEY is set). Hosts such as Railway's trial/Hobby plans block outgoing SMTP ports
    (465/587), so a plain SMTP connection there hangs forever; HTTPS is never blocked.
  - SMTP via nodemailer for anything else (e.g. Gmail with an app password).
  Every send has a hard time limit, so an email problem can never hang a request.

  Sender: "Euphoria" <NODEMAIL_EMAIL> by default. A custom NODEMAIL_FROM (e.g.
  noreply@euphoria.fonder.tech) is used only when NODEMAIL_FROM_VERIFIED=true, i.e. after the
  domain is verified with the provider (SPF + DKIM), otherwise it would look spoofed and land in spam.
*/

const SEND_TIMEOUT_MS = 12000;

// Reads a setting, ignoring stray whitespace and surrounding quotes (e.g. a value pasted as
// "smtp.resend.com" with the quote marks into a hosting dashboard).
const env = (name) => {
  const v = process.env[name];
  if (v == null) return "";
  return String(v).trim().replace(/^(['"])(.*)\1$/, "$2").trim();
};

const smtpUser = () => env("NODEMAIL_USER") || env("NODEMAIL_EMAIL");
const usingResend = () => Boolean(env("RESEND_API_KEY")) || /resend\.com$/i.test(env("NODEMAIL_HOST"));
const resendKey = () => (usingResend() ? env("RESEND_API_KEY") || env("NODEMAIL_APP_PASSWORD") : null);
const isConfigured = () => Boolean(resendKey() || (smtpUser() && env("NODEMAIL_APP_PASSWORD")));

const senderString = () => {
  const custom = env("NODEMAIL_FROM");
  // Resend can only send from a domain verified in Resend, so with Resend the custom address is
  // always used. With Gmail/other SMTP it is used only once marked verified, or it looks spoofed.
  if (custom && (usingResend() || env("NODEMAIL_FROM_VERIFIED").toLowerCase() === "true")) return custom;
  const name = env("NODEMAIL_FROM_NAME") || "Euphoria";
  return `${name} <${env("NODEMAIL_EMAIL") || smtpUser()}>`;
};

// One line at startup saying how email is set up (never prints keys or passwords).
const describeSetup = () => {
  if (!isConfigured()) return "[email] Not configured: emails will be skipped.";
  const via = usingResend() ? "Resend (HTTPS API)" : `SMTP ${env("NODEMAIL_HOST") || "smtp.gmail.com"}:${env("NODEMAIL_PORT") || 587}`;
  const warn = usingResend() && !env("NODEMAIL_FROM") ? " WARNING: set NODEMAIL_FROM to an address on your Resend-verified domain." : "";
  return `[email] Sending via ${via} as ${senderString()}.${warn}`;
};
const senderDomain = () => {
  const s = senderString();
  return ((s.match(/<([^>]+)>/) || [, s])[1].split("@")[1] || "localhost").trim();
};

const withTimeout = (promise, ms, what) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`${what} timed out after ${ms / 1000}s`)), ms))]);

// ---- Resend HTTPS API
const sendViaResend = async (message) => {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resendKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: message.from,
      to: [message.to],
      subject: message.subject,
      html: message.html,
      text: message.text,
      ...(message.replyTo ? { reply_to: message.replyTo } : {}),
      headers: message.headers,
    }),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Resend ${res.status}: ${body.message || body.name || "request failed"}`);
  return { messageId: body.id, accepted: [message.to] };
};

// ---- SMTP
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
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  });
  return transporter;
};
const sendViaSmtp = async (message) => {
  const result = await getTransporter().sendMail({
    ...message,
    messageId: `<${Date.now()}.${Math.random().toString(36).slice(2)}@${senderDomain()}>`,
  });
  return { messageId: result.messageId, accepted: result.accepted };
};

const send = async (to, { subject, html, text }, { category = "account" } = {}) => {
  if (!isConfigured()) {
    console.warn(`[email] Skipped "${subject}": email is not configured.`);
    return { success: false, skipped: true };
  }
  const message = {
    from: senderString(),
    to,
    subject,
    html,
    text,
    ...(process.env.NODEMAIL_REPLY_TO ? { replyTo: process.env.NODEMAIL_REPLY_TO } : {}),
    headers: { "X-Entity-Ref-ID": `${category}-${Date.now()}` }, // stops Gmail threading unrelated emails together
  };
  const via = resendKey() ? "resend" : "smtp";
  try {
    const result = await withTimeout(via === "resend" ? sendViaResend(message) : sendViaSmtp(message), SEND_TIMEOUT_MS + 1000, `Email (${via})`);
    console.log(`[email] Sent "${subject}" via ${via}`);
    return { success: true, via, ...result };
  } catch (error) {
    console.error(`[email] Failed to send "${subject}" via ${via}: ${error.message}`);
    throw error;
  }
};

// Starts sending without making the caller wait; failures are logged, never thrown.
const sendInBackground = (promise, label) => {
  Promise.resolve(promise).catch((e) => console.error(`[email] ${label}: ${e.message}`));
};

exports.isEmailConfigured = isConfigured;
exports.describeEmailSetup = describeSetup;
exports.sendInBackground = sendInBackground;

exports.sendVerificationEmail = (email, name, token) => send(email, verificationEmail(name, token), { category: "verify" });

// Sent to new Google sign-ups (no password involved).
exports.sendAccountConfirmationEmail = (email, name) => send(email, welcomeEmail(name), { category: "welcome" });

exports.sendPasswordResetEmail = (email, name, token) => send(email, passwordResetEmail(name, token), { category: "reset" });

exports.sendNotificationEmail = (email, name, subject, message, buttonText = null, buttonUrl = null) =>
  send(email, notificationEmail(name, subject, message, buttonText, buttonUrl), { category: "notice" });
