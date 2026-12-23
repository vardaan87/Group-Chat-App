import {
  ChatMessageError,
  createChatMessage,
} from "../../services/chatMessageService.js";

let chatSocketServer;

const initializeChat = (io) => {
  chatSocketServer = io;
};

const registerChatHandlers = (socket) => {
  const userId = socket.data.userId;
  socket.join(`user:${userId}`);
  socket.emit("chat:authenticated", { userId });

  socket.on("chat:send", async (payload, acknowledge) => {
    const respond =
      typeof acknowledge === "function" ? acknowledge : () => {};
    try {
      const result = await createChatMessage(userId, payload);
      broadcastMessage(result.record, result.recipientUserIds);
      respond({ success: true, data: result.data });
    } catch (error) {
      if (error instanceof ChatMessageError) {
        respond({
          success: false,
          message: error.message,
          status: error.statusCode,
        });
        return;
      }

      console.error("Unable to save chat message over Socket.IO:", error);
      respond({
        success: false,
        message: "Unable to save chat message",
        status: 500,
      });
    }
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

export { broadcastMessage, initializeChat, registerChatHandlers };
