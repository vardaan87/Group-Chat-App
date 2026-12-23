import jwt from "jsonwebtoken";
import { WebSocket, WebSocketServer } from "ws";

let chatWebSocketServer;

const sendEvent = (socket, event) => {
  if (socket.readyState !== WebSocket.OPEN) {
    return;
  }

  socket.send(JSON.stringify(event), (error) => {
    if (error) {
      console.error("Unable to send chat WebSocket event:", error);
    }
  });
};

const rejectSocket = (socket, message, code = 1008) => {
  sendEvent(socket, { type: "error", message });
  socket.close(code, message);
};

const authenticateSocket = (socket, rawMessage) => {
  let event;
  try {
    event = JSON.parse(rawMessage.toString());
  } catch {
    rejectSocket(socket, "Invalid authentication message");
    return;
  }

  if (
    typeof event !== "object" ||
    event === null ||
    event.type !== "authenticate" ||
    typeof event.token !== "string"
  ) {
    rejectSocket(socket, "Authentication is required");
    return;
  }

  if (!process.env.JWT_SECRET_KEY) {
    console.error("JWT_SECRET_KEY is not configured");
    rejectSocket(socket, "Authentication is unavailable", 1011);
    return;
  }

  let decoded;
  try {
    decoded = jwt.verify(event.token, process.env.JWT_SECRET_KEY);
  } catch {
    rejectSocket(socket, "Invalid or expired token");
    return;
  }

  if (
    typeof decoded !== "object" ||
    decoded === null ||
    !Number.isInteger(decoded.id)
  ) {
    rejectSocket(socket, "Invalid or expired token");
    return;
  }

  socket.userId = decoded.id;
  sendEvent(socket, { type: "authenticated", userId: decoded.id });
};

const attachChatSocket = (server) => {
  chatWebSocketServer = new WebSocketServer({
    noServer: true,
    maxPayload: 4096,
  });

  server.on("upgrade", (request, socket, head) => {
    let pathname;
    try {
      pathname = new URL(request.url || "/", "http://localhost").pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== "/ws/chat") {
      socket.destroy();
      return;
    }

    chatWebSocketServer.handleUpgrade(request, socket, head, (webSocket) => {
      chatWebSocketServer.emit("connection", webSocket, request);
    });
  });

  chatWebSocketServer.on("connection", (socket) => {
    const authTimeout = setTimeout(() => {
      if (!Number.isInteger(socket.userId)) {
        socket.close(1008, "Authentication timed out");
      }
    }, 10000);

    socket.once("message", (rawMessage) => {
      clearTimeout(authTimeout);
      authenticateSocket(socket, rawMessage);
    });

    socket.once("close", () => {
      clearTimeout(authTimeout);
    });

    socket.on("error", (error) => {
      console.error("Chat WebSocket error:", error);
    });
  });
};

const broadcastMessage = (record, recipientUserIds = null) => {
  if (!chatWebSocketServer) {
    return;
  }

  for (const socket of chatWebSocketServer.clients) {
    if (
      !Number.isInteger(socket.userId) ||
      (recipientUserIds && !recipientUserIds.includes(socket.userId))
    ) {
      continue;
    }

    sendEvent(socket, {
      type: "message",
      data: {
        id: record.id,
        conversationId: record.conversationId || null,
        userId: record.userId,
        senderName: record.sender?.name,
        message: record.message,
        createdAt: record.createdAt,
        isMine: record.userId === socket.userId,
      },
    });
  }
};

export { attachChatSocket, broadcastMessage };
