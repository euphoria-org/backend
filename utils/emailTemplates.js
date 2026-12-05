/*
  Euphoria's emails: one shared layout in the site's Calm Clarity colours.
  Table-based with inline styles so it renders the same in Gmail, Outlook and Apple Mail.
  Every builder returns { subject, html, text } — the plain-text part helps deliverability.
*/

const C = {
  ink: "#14232A",
  teal: "#1E6F6A",
  sage: "#8DB596",
  paper: "#F5F7F4",
  mist: "#E4EDEA",
  line: "#D3DDD9",
  muted: "#5B6B70",
  night: "#0B1416",
  marigold: "#E9A23B",
  indigo: "#3D5A98",
  rose: "#C9667A",
};
const FONT = "'Inter', -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const esc = (s = "") =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// Images and footer links always point at the public site, even when the app runs locally.
const siteUrl = () => (process.env.PUBLIC_SITE_URL || process.env.FRONTEND_URL || "https://euphoria.fonder.tech").replace(/\/+$/, "");
const assetUrl = () => {
  const s = siteUrl();
  return /localhost|127\.0\.0\.1/.test(s) ? "https://euphoria.fonder.tech" : s;
};
const appUrl = () => (process.env.FRONTEND_URL || "https://euphoria.fonder.tech").replace(/\/+$/, "");

const firstName = (name) => esc(String(name || "").trim().split(/\s+/)[0] || "there");

const button = (href, label) => `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 8px">
    <tr><td align="center" bgcolor="${C.ink}" style="border-radius:12px">
      <!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${esc(href)}" style="height:50px;v-text-anchor:middle;width:260px" arcsize="22%" fillcolor="${C.ink}" stroke="f"><center style="color:#ffffff;font-family:Arial,sans-serif;font-size:16px;font-weight:600">${esc(label)}</center></v:roundrect><![endif]-->
      <!--[if !mso]><!-- --><a href="${esc(href)}" target="_blank" style="display:inline-block;padding:15px 28px;font-family:${FONT};font-size:16px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:12px;background:${C.ink}">${esc(label)} &rarr;</a><!--<![endif]-->
    </td></tr>
  </table>`;

const linkFallback = (href) => `
  <p style="margin:22px 0 6px;font-size:13px;line-height:20px;color:${C.muted}">If the button doesn't work, copy this link into your browser:</p>
  <p style="margin:0;padding:12px 14px;background:${C.paper};border:1px solid ${C.line};border-radius:10px;font-family:Menlo,Consolas,monospace;font-size:12px;line-height:18px;color:${C.ink};word-break:break-all">${esc(href)}</p>`;

const note = (text, tone = "teal") => {
  const bar = { teal: C.teal, marigold: C.marigold, rose: C.rose }[tone] || C.teal;
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0">
    <tr><td style="border-left:3px solid ${bar};background:${C.paper};border-radius:0 10px 10px 0;padding:12px 16px;font-size:14px;line-height:22px;color:${C.muted}">${text}</td></tr>
  </table>`;
};

// The four tests as a compact row (used in welcome emails).
const testRow = () => {
  const tests = [
    ["Personality", "MBTI", C.teal, "/test"],
    ["Wellbeing", "PERMA", C.marigold, "/perma-test"],
    ["Reasoning", "IQ", C.indigo, "/iq-test"],
    ["Emotional intelligence", "EQ", C.rose, "/eq-test"],
  ];
  const cell = ([label, short, color, path]) => `
    <td width="50%" valign="top" style="padding:6px">
      <a href="${appUrl()}${path}" target="_blank" style="display:block;text-decoration:none;border:1px solid ${C.line};border-radius:12px;padding:14px 16px;background:#ffffff">
        <span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:${color};margin-right:8px;vertical-align:middle"></span>
        <span style="font-size:13px;font-weight:600;color:${C.ink};vertical-align:middle">${short}</span>
        <span style="display:block;margin-top:4px;font-size:13px;color:${C.muted}">${label}</span>
      </a>
    </td>`;
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px -6px 0">
    <tr>${cell(tests[0])}${cell(tests[1])}</tr>
    <tr>${cell(tests[2])}${cell(tests[3])}</tr>
  </table>`;
};

/* The shared frame: preheader, logo, white card, footer. */
const layout = ({ preheader, title, body, accent = C.teal }) => `<!DOCTYPE html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="x-apple-disable-message-reformatting" />
  <meta name="color-scheme" content="light only" />
  <meta name="supported-color-schemes" content="light" />
  <title>${esc(title)}</title>
  <style>
    body { margin:0; padding:0; background:${C.paper}; }
    a { color:${C.teal}; }
    @media (max-width: 620px) {
      .card { padding:28px 22px !important; border-radius:16px !important; }
      .h1 { font-size:24px !important; line-height:30px !important; }
      .wrap { padding:20px 12px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:${C.paper};-webkit-font-smoothing:antialiased">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${esc(preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.paper}">
    <tr><td align="center" class="wrap" style="padding:36px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;font-family:${FONT};color:${C.ink}">
        <!-- Brand -->
        <tr><td style="padding:0 4px 22px">
          <a href="${siteUrl()}" target="_blank" style="text-decoration:none;color:${C.ink}">
            <img src="${assetUrl()}/Logo.png" width="36" height="36" alt="" style="vertical-align:middle;border:0;border-radius:9px" />
            <span style="vertical-align:middle;margin-left:10px;font-size:19px;font-weight:700;letter-spacing:-0.3px;color:${C.ink}">Euphoria</span>
          </a>
        </td></tr>
        <!-- Card -->
        <tr><td class="card" style="background:#ffffff;border:1px solid ${C.line};border-radius:20px;padding:40px 40px 36px">
          <div style="height:4px;width:44px;border-radius:2px;background:${accent};margin:0 0 24px"></div>
          <h1 class="h1" style="margin:0 0 14px;font-size:27px;line-height:34px;font-weight:700;letter-spacing:-0.5px;color:${C.ink}">${esc(title)}</h1>
          ${body}
        </td></tr>
        <!-- Footer -->
        <tr><td style="padding:24px 8px 0;text-align:center;font-size:12px;line-height:19px;color:${C.muted}">
          <p style="margin:0 0 8px">
            <a href="${siteUrl()}" target="_blank" style="color:${C.muted};text-decoration:none">euphoria.fonder.tech</a>
            &nbsp;&middot;&nbsp;
            <a href="${siteUrl()}/faq" target="_blank" style="color:${C.muted};text-decoration:none">FAQ</a>
            &nbsp;&middot;&nbsp;
            <a href="${siteUrl()}/contact" target="_blank" style="color:${C.muted};text-decoration:none">Contact</a>
          </p>
          <p style="margin:0">Research-based tests for personality, wellbeing, reasoning and emotional intelligence.<br />This is an automated email, so replies aren't read.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

const p = (html) => `<p style="margin:0 0 14px;font-size:16px;line-height:26px;color:${C.muted}">${html}</p>`;

/* ---------- emails ---------- */

exports.verificationEmail = (name, token) => {
  const url = `${appUrl()}/verify-email?token=${encodeURIComponent(token)}`;
  return {
    subject: "Confirm your email for Euphoria",
    html: layout({
      preheader: "One click to confirm your email and keep your results safe.",
      title: "Confirm your email",
      body:
        p(`Hi ${firstName(name)}, welcome to Euphoria. Confirm this is your email so we can keep your results safe and help you get back in if you forget your password.`) +
        button(url, "Confirm my email") +
        linkFallback(url) +
        note("This link works for 24 hours. If you didn't create a Euphoria account, you can ignore this email."),
    }),
    text: `Hi ${String(name || "there").split(" ")[0]},\n\nConfirm your email for Euphoria by opening this link (it works for 24 hours):\n${url}\n\nIf you didn't create a Euphoria account, you can ignore this email.\n\nEuphoria · ${siteUrl()}`,
  };
};

exports.welcomeEmail = (name) => {
  const url = `${appUrl()}/dashboard`;
  return {
    subject: "Welcome to Euphoria",
    html: layout({
      preheader: "Your account is ready. Pick a test and see what it says about you.",
      title: "You're in. Welcome to Euphoria",
      body:
        p(`Hi ${firstName(name)}, your account is ready and signed in with Google. Every test you take is saved to your dashboard, explained in plain language.`) +
        p(`Not sure where to start? Most people begin with the personality test:`) +
        testRow() +
        button(url, "Open my dashboard") +
        note("Want to sign in with an email and password too? Use “Forgot password” on the sign-in page to set one."),
    }),
    text: `Hi ${String(name || "there").split(" ")[0]},\n\nYour Euphoria account is ready. Take a test:\n- Personality (MBTI): ${appUrl()}/test\n- Wellbeing (PERMA): ${appUrl()}/perma-test\n- Reasoning (IQ): ${appUrl()}/iq-test\n- Emotional intelligence (EQ): ${appUrl()}/eq-test\n\nYour dashboard: ${url}\n\nEuphoria · ${siteUrl()}`,
  };
};

exports.passwordResetEmail = (name, token) => {
  const url = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  return {
    subject: "Reset your Euphoria password",
    html: layout({
      preheader: "Use this link within the hour to choose a new password.",
      title: "Reset your password",
      accent: C.marigold,
      body:
        p(`Hi ${firstName(name)}, we received a request to reset the password for your Euphoria account. Choose a new one with the button below.`) +
        button(url, "Choose a new password") +
        linkFallback(url) +
        note("This link expires in 1 hour and can only be used once. If you didn't ask for a reset, ignore this email: your password stays the same.", "marigold"),
    }),
    text: `Hi ${String(name || "there").split(" ")[0]},\n\nReset your Euphoria password with this link (it expires in 1 hour):\n${url}\n\nIf you didn't ask for this, ignore this email and your password stays the same.\n\nEuphoria · ${siteUrl()}`,
  };
};

exports.notificationEmail = (name, subject, message, buttonText, buttonUrl) => {
  const safeButton = buttonText && buttonUrl && /^https?:\/\//.test(buttonUrl);
  const paragraphs = String(message || "")
    .split(/\n{2,}/)
    .map((para) => p(esc(para).replace(/\n/g, "<br />")))
    .join("");
  return {
    subject: `${subject} · Euphoria`,
    html: layout({
      preheader: String(message || "").slice(0, 110),
      title: subject,
      body: p(`Hi ${firstName(name)},`) + paragraphs + (safeButton ? button(buttonUrl, buttonText) : ""),
    }),
    text: `Hi ${String(name || "there").split(" ")[0]},\n\n${message}\n${safeButton ? `\n${buttonText}: ${buttonUrl}\n` : ""}\nEuphoria · ${siteUrl()}`,
  };
};
