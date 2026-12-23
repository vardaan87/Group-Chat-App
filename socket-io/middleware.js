import jwt from "jsonwebtoken";

const createAuthenticationError = (code, message) => {
  const error = new Error(message);
  error.data = { code };
  return error;
};

const authenticateSocket = (socket, next) => {
  const token = socket.handshake.auth?.token;
  if (typeof token !== "string" || !token) {
    return next(
      createAuthenticationError(
        "AUTH_REQUIRED",
        "Authentication is required",
      ),
    );
  }

  if (!process.env.JWT_SECRET_KEY) {
    console.error("JWT_SECRET_KEY is not configured");
    return next(
      createAuthenticationError(
        "AUTH_UNAVAILABLE",
        "Authentication is unavailable",
      ),
    );
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);
  } catch {
    return next(
      createAuthenticationError(
        "AUTH_INVALID",
        "Invalid or expired token",
      ),
    );
  }

  if (
    typeof decoded !== "object" ||
    decoded === null ||
    !Number.isInteger(decoded.id)
  ) {
    return next(
      createAuthenticationError(
        "AUTH_INVALID",
        "Invalid or expired token",
      ),
    );
  }

  socket.data.userId = decoded.id;
  return next();
};

export { authenticateSocket };
