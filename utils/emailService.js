const nodemailer = require("nodemailer");
const {
  getWelcomeTemplate,
  getVerificationTemplate,
  getAccountConfirmationTemplate,
} = require("./emailTemplatesProfessional");

/*
  Sends Euphoria's emails over SMTP (Gmail with an app password in production).
  - Sender: NODEMAIL_FROM if set (e.g. "Euphoria <noreply@euphoria.fonder.tech>"), otherwise
    "Euphoria" <NODEMAIL_EMAIL>. Gmail only keeps a different From address if it has been added
    and verified under Gmail > Settings > Accounts > "Send mail as"; otherwise it rewrites it.
  - If email isn't configured, sending is skipped with a warning instead of failing the request.
*/

const escapeHtml = (s = "") =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const isConfigured = () => Boolean(process.env.NODEMAIL_EMAIL && process.env.NODEMAIL_APP_PASSWORD);

const fromAddress = () => process.env.NODEMAIL_FROM || `"Euphoria" <${process.env.NODEMAIL_EMAIL}>`;

const frontendUrl = () => (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "");

let transporter = null;
const getTransporter = () => {
  if (transporter) return transporter;
  const port = Number(process.env.NODEMAIL_PORT) || 587;
  transporter = nodemailer.createTransport({
    host: process.env.NODEMAIL_HOST || "smtp.gmail.com",
    port,
    secure: port === 465, // 465 = TLS from the start; 587 = STARTTLS (required below)
    requireTLS: port !== 465,
    auth: {
      user: process.env.NODEMAIL_EMAIL,
      pass: process.env.NODEMAIL_APP_PASSWORD,
    },
  });
  return transporter;
};

const listHeaders = (priority = "normal") => ({
  ...(priority === "high" ? { "X-Priority": "2", Importance: "High" } : { "X-Priority": "3", Importance: "Normal" }),
  "List-Unsubscribe": `<mailto:${process.env.NODEMAIL_EMAIL}?subject=unsubscribe>`,
});

const send = async (options) => {
  if (!isConfigured()) {
    console.warn(`[email] Skipped "${options.subject}": NODEMAIL_EMAIL / NODEMAIL_APP_PASSWORD are not set.`);
    return { success: false, skipped: true };
  }
  const result = await getTransporter().sendMail({ from: fromAddress(), ...options });
  return { success: true, messageId: result.messageId };
};

exports.isEmailConfigured = isConfigured;

exports.sendWelcomeEmailWithCredentials = (email, name, password) =>
  send({
    to: email,
    subject: "Welcome to Euphoria - Account Created Successfully",
    html: getWelcomeTemplate(name, email, password),
    headers: listHeaders(),
  });

exports.sendVerificationEmail = (email, name, verificationToken) =>
  send({
    to: email,
    subject: "Email Verification Required - Euphoria",
    html: getVerificationTemplate(name, verificationToken),
    headers: listHeaders("high"),
  });

exports.sendAccountConfirmationEmail = (email, name) =>
  send({
    to: email,
    subject: "Welcome to Euphoria - Account Created Successfully!",
    html: getAccountConfirmationTemplate(name),
    headers: listHeaders(),
  });

exports.sendPasswordResetEmail = (email, name, resetToken) => {
  const resetUrl = `${frontendUrl()}/reset-password?token=${encodeURIComponent(resetToken)}`;
  return send({
    to: email,
    subject: "Reset your Euphoria password",
    headers: listHeaders("high"),
    text: `Hi ${name || "there"},\n\nWe received a request to reset your Euphoria password. Open this link to choose a new one (it expires in 1 hour):\n\n${resetUrl}\n\nIf you didn't ask for this, you can ignore this email.\n\nEuphoria`,
    html: `
      <div style="font-family: Inter, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; color: #14232a; background: #f5f7f4;">
        <div style="background: #ffffff; border: 1px solid #d3ddd9; border-radius: 16px; padding: 32px;">
          <h1 style="margin: 0 0 12px; font-size: 22px;">Reset your password</h1>
          <p style="margin: 0 0 16px; color: #5b6b70; line-height: 1.6;">Hi ${escapeHtml(name || "there")}, we received a request to reset the password for your Euphoria account.</p>
          <p style="margin: 24px 0;">
            <a href="${resetUrl}" style="background: #14232a; color: #ffffff; padding: 12px 22px; border-radius: 10px; text-decoration: none; display: inline-block; font-weight: 600;">Choose a new password</a>
          </p>
          <p style="margin: 0 0 8px; color: #5b6b70; font-size: 14px;">If the button doesn't work, copy this link into your browser:</p>
          <p style="margin: 0 0 20px; word-break: break-all; font-size: 13px; background: #e4edea; padding: 10px; border-radius: 8px;">${resetUrl}</p>
          <p style="margin: 0; color: #5b6b70; font-size: 14px;">The link expires in 1 hour. If you didn't ask for this, you can ignore this email.</p>
        </div>
        <p style="text-align: center; font-size: 12px; color: #5b6b70; margin-top: 16px;">This is an automated email from Euphoria. Please don't reply.</p>
      </div>`,
  });
};

exports.sendNotificationEmail = (email, name, subject, message, buttonText = null, buttonUrl = null) => {
  const { getBaseTemplate } = require("./emailTemplates");
  const safeSubject = escapeHtml(subject);
  const content = `
      <div class="header">
          <h1>${safeSubject}</h1>
          <p>An update from Euphoria</p>
      </div>
      <div class="content">
          <div class="greeting">Hello ${escapeHtml(name)},</div>
          <div class="message">${escapeHtml(message)}</div>
          ${
            buttonText && buttonUrl && /^https?:\/\//.test(buttonUrl)
              ? `<div class="button-center"><a href="${escapeHtml(buttonUrl)}" class="button">${escapeHtml(buttonText)}</a></div>`
              : ""
          }
      </div>`;
  return send({
    to: email,
    subject: `${subject} - Euphoria`,
    html: getBaseTemplate(safeSubject, content, "#1e6f6a"),
  });
};
