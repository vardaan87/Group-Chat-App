import ChatMessage from "../models/chatMessageModel.js";
import { broadcastMessage } from "../config/chatSocket.js";

const MAX_MESSAGE_LENGTH = 2000;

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
  const message =
    typeof req.body?.message === "string" ? req.body.message.trim() : "";

  if (!message) {
    return res
      .status(400)
      .json({ success: false, message: "Message cannot be empty" });
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({
      success: false,
      message: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer`,
    });
  }

  try {
    const record = await ChatMessage.create({
      userId: req.user.id,
      message,
    });
    await record.reload({ include: [{ association: "sender", attributes: ["name"] }] });
    broadcastMessage(record);

    return res.status(201).json({
      success: true,
      data: serializeMessage(record, req.user.id),
    });
  } catch (error) {
    console.error("Unable to save chat message:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to save chat message" });
  }
};

export { listMessages, createMessage };
