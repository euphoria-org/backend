/*
  Euphoria's emails. Deliberately plain: logo, a heading, a few lines, one button, one-line footer.
  Table-based with inline styles so it looks the same in Gmail, Outlook and Apple Mail.
  Every builder returns { subject, html, text }.
*/

const INK = "#14232A";
const MUTED = "#5B6B70";
const LINE = "#E4EDEA";
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const esc = (s = "") =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// Links into the app follow FRONTEND_URL; the logo and footer always use the public site.
const appUrl = () => (process.env.FRONTEND_URL || "https://euphoria.fonder.tech").replace(/\/+$/, "");
const siteUrl = () => {
  const s = (process.env.PUBLIC_SITE_URL || process.env.FRONTEND_URL || "").replace(/\/+$/, "");
  return !s || /localhost|127\.0\.0\.1/.test(s) ? "https://euphoria.fonder.tech" : s;
};
const first = (name) => String(name || "").trim().split(/\s+/)[0] || "there";

const para = (html, small = false) =>
  `<p style="margin:0 0 16px;font-size:${small ? 13 : 15}px;line-height:${small ? 20 : 24}px;color:${small ? MUTED : INK}">${html}</p>`;

const button = (href, label) => `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px">
    <tr><td bgcolor="${INK}" style="border-radius:8px">
      <a href="${esc(href)}" target="_blank" style="display:inline-block;padding:12px 20px;font-family:${FONT};font-size:14px;font-weight:600;line-height:18px;color:#ffffff;text-decoration:none;border-radius:8px">${esc(label)}</a>
    </td></tr>
  </table>`;

const layout = ({ preheader, title, body }) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="x-apple-disable-message-reformatting" />
  <meta name="color-scheme" content="light only" />
  <title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background:#ffffff">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff">
    <tr><td align="center" style="padding:40px 20px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;font-family:${FONT};color:${INK};text-align:left">
        <tr><td style="padding:0 0 32px">
          <a href="${siteUrl()}" target="_blank"><img src="${siteUrl()}/Logo.png" width="32" height="32" alt="Euphoria" style="display:block;border:0" /></a>
        </td></tr>
        <tr><td>
          <h1 style="margin:0 0 16px;font-size:20px;line-height:28px;font-weight:600;color:${INK}">${esc(title)}</h1>
          ${body}
        </td></tr>
        <tr><td style="padding:24px 0 0;border-top:1px solid ${LINE};font-size:12px;line-height:18px;color:${MUTED}">
          Euphoria &middot; <a href="${siteUrl()}" target="_blank" style="color:${MUTED};text-decoration:underline">euphoria.fonder.tech</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

const footerText = () => `\n\n— Euphoria\n${siteUrl()}`;

exports.verificationEmail = (name, token) => {
  const url = `${appUrl()}/verify-email?token=${encodeURIComponent(token)}`;
  return {
    subject: "Confirm your email",
    html: layout({
      preheader: "Confirm your email address for Euphoria.",
      title: "Confirm your email",
      body:
        para(`Hi ${esc(first(name))}, please confirm this is your email address so we can keep your results safe.`) +
        button(url, "Confirm email") +
        para(`This link works for 24 hours. If you didn't sign up for Euphoria, you can ignore this email.`, true) +
        para(`Or paste this link into your browser:<br /><a href="${esc(url)}" style="color:${MUTED};word-break:break-all">${esc(url)}</a>`, true),
    }),
    text: `Hi ${first(name)},\n\nPlease confirm your email address for Euphoria:\n${url}\n\nThis link works for 24 hours. If you didn't sign up, you can ignore this email.${footerText()}`,
  };
};

exports.welcomeEmail = (name) => {
  const url = `${appUrl()}/dashboard`;
  return {
    subject: "Welcome to Euphoria",
    html: layout({
      preheader: "Your account is ready.",
      title: "Welcome to Euphoria",
      body:
        para(`Hi ${esc(first(name))}, your account is ready. Take any of the four tests — personality, wellbeing, reasoning or emotional intelligence — and your results are saved to your dashboard.`) +
        button(url, "Go to your dashboard") +
        para(`You signed up with Google. To also sign in with a password, use "Forgot password" on the sign-in page.`, true),
    }),
    text: `Hi ${first(name)},\n\nYour Euphoria account is ready. Take any of the four tests and your results are saved to your dashboard:\n${url}\n\nYou signed up with Google. To also sign in with a password, use "Forgot password" on the sign-in page.${footerText()}`,
  };
};

exports.passwordResetEmail = (name, token) => {
  const url = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  return {
    subject: "Reset your password",
    html: layout({
      preheader: "A link to choose a new Euphoria password.",
      title: "Reset your password",
      body:
        para(`Hi ${esc(first(name))}, we got a request to reset your Euphoria password.`) +
        button(url, "Choose a new password") +
        para(`This link expires in 1 hour. If you didn't ask for this, ignore this email and your password won't change.`, true) +
        para(`Or paste this link into your browser:<br /><a href="${esc(url)}" style="color:${MUTED};word-break:break-all">${esc(url)}</a>`, true),
    }),
    text: `Hi ${first(name)},\n\nWe got a request to reset your Euphoria password. Choose a new one here (expires in 1 hour):\n${url}\n\nIf you didn't ask for this, ignore this email and your password won't change.${footerText()}`,
  };
};

exports.notificationEmail = (name, subject, message, buttonText, buttonUrl) => {
  const withButton = buttonText && buttonUrl && /^https?:\/\//.test(buttonUrl);
  const body = String(message || "")
    .split(/\n{2,}/)
    .map((p) => para(esc(p).replace(/\n/g, "<br />")))
    .join("");
  return {
    subject,
    html: layout({
      preheader: String(message || "").slice(0, 100),
      title: subject,
      body: para(`Hi ${esc(first(name))},`) + body + (withButton ? button(buttonUrl, buttonText) : ""),
    }),
    text: `Hi ${first(name)},\n\n${message}${withButton ? `\n\n${buttonText}: ${buttonUrl}` : ""}${footerText()}`,
  };
};
