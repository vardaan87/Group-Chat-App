import jwt from "jsonwebtoken";
import { Server } from "socket.io";

let chatSocketServer;

const createAuthenticationError = (code, message) => {
  const error = new Error(message);
  error.data = { code };
  return error;
};

const attachChatSocket = (server) => {
  chatSocketServer = new Server(server);

  chatSocketServer.use((socket, next) => {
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
  });

  chatSocketServer.on("connection", (socket) => {
    const userId = socket.data.userId;
    socket.join(`user:${userId}`);
    socket.emit("chat:authenticated", { userId });
  });
};

const broadcastMessage = (record, recipientUserIds = null) => {
  if (!chatSocketServer) {
    return;
  }

  const message = {
    id: record.id,
    conversationId: record.conversationId || null,
    userId: record.userId,
    senderName: record.sender?.name,
    message: record.message,
    createdAt: record.createdAt,
  };
  const userIds =
    recipientUserIds ||
    new Set(
      Array.from(chatSocketServer.sockets.sockets.values())
        .map((socket) => socket.data.userId)
        .filter(Number.isInteger),
    );

  for (const userId of userIds) {
    chatSocketServer.to(`user:${userId}`).emit("chat:message", {
      ...message,
      isMine: record.userId === userId,
    });
  }
};

export { attachChatSocket, broadcastMessage };
