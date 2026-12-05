/*
  Request hardening shared by every route.
*/

const isProduction = () => process.env.NODE_ENV === "production";

// Remove keys that MongoDB would treat as operators ("$ne", "$gt"…) or paths ("a.b") from
// user-supplied objects, so values like {"sessionId": {"$ne": null}} can't become queries.
const stripOperators = (value) => {
  if (Array.isArray(value)) return value.map(stripOperators);
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (k.startsWith("$") || k.includes(".")) continue;
      out[k] = stripOperators(v);
    }
    return out;
  }
  return value;
};

exports.sanitizeInput = (req, res, next) => {
  if (req.body && typeof req.body === "object") req.body = stripOperators(req.body);
  if (req.params && typeof req.params === "object") {
    for (const k of Object.keys(req.params)) req.params[k] = stripOperators(req.params[k]);
  }
  next();
};

// In production, never send internal error details (error.message, stacks) to clients.
// Many controllers include an `error` field in 5xx responses; this removes it centrally.
exports.hideErrorDetails = (req, res, next) => {
  if (!isProduction()) return next();
  const json = res.json.bind(res);
  res.json = (body) => {
    if (body && typeof body === "object" && !Array.isArray(body) && "error" in body) {
      const { error, ...rest } = body; // eslint-disable-line no-unused-vars
      return json(rest);
    }
    return json(body);
  };
  next();
};

exports.notFound = (req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
};

// Final error handler: always JSON, never an HTML stack trace.
// eslint-disable-next-line no-unused-vars
exports.errorHandler = (err, req, res, next) => {
  const status =
    err.type === "entity.parse.failed" ? 400 : err.type === "entity.too.large" ? 413 : err.status || err.statusCode || 500;
  if (status >= 500) console.error("Unhandled error:", err);
  const message =
    status === 400
      ? "The request body isn't valid JSON."
      : status === 413
      ? "The request is too large."
      : status === 403
      ? "Forbidden"
      : "Something went wrong. Please try again.";
  res.status(status).json({
    success: false,
    message,
    ...(isProduction() ? {} : { error: err.message }),
  });
};
