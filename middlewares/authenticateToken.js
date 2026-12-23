import jwt from "jsonwebtoken";

const authenticateToken = (req, res, next) => {
  const authorization = req.headers.authorization;
  const token = authorization?.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";

  if (!token) {
    return res
      .status(401)
      .json({ success: false, message: "Authentication is required" });
  }

  if (!process.env.JWT_SECRET_KEY) {
    console.error("JWT_SECRET_KEY is not configured");
    return res
      .status(500)
      .json({ success: false, message: "Authentication is unavailable" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);
    if (
      typeof decoded !== "object" ||
      decoded === null ||
      !Number.isInteger(decoded.id)
    ) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid or expired token" });
    }

    req.user = { id: decoded.id };
    return next();
  } catch {
    return res
      .status(401)
      .json({ success: false, message: "Invalid or expired token" });
  }
};

export default authenticateToken;
