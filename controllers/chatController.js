import ChatMessage from "../models/chatMessageModel.js";
import { broadcastMessage } from "../config/chatSocket.js";
import {
  ChatMessageError,
  createGroupMessage,
} from "../services/chatMessageService.js";

const serializeMessage = (record, userId) => ({
  id: record.id,
  conversationId: null,
  userId: record.userId,
  senderName: record.sender?.name,
  message: record.message,
  createdAt: record.createdAt,
  isMine: record.userId === userId,
});

const listMessages = async (req, res) => {
  try {
    const records = await ChatMessage.findAll({
      attributes: ["id", "userId", "message", "createdAt"],
      include: [{ association: "sender", attributes: ["name"] }],
      order: [
        ["createdAt", "DESC"],
        ["id", "DESC"],
      ],
    });

    return res.json({
      success: true,
      data: records.reverse().map((record) => serializeMessage(record, req.user.id)),
    });
  } catch (error) {
    console.error("Unable to load chat messages:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to load chat messages" });
  }
};

const createMessage = async (req, res) => {
  try {
    const result = await createGroupMessage(req.user.id, req.body?.message);
    broadcastMessage(result.record, result.recipientUserIds);

    return res.status(201).json({
      success: true,
      data: result.data,
    });
  } catch (error) {
    if (error instanceof ChatMessageError) {
      return res
        .status(error.statusCode)
        .json({ success: false, message: error.message });
    }

    console.error("Unable to save chat message:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to save chat message" });
  }
};

export { listMessages, createMessage };
