import { Op } from "sequelize";
import sequelize from "../config/database.js";
import ChatConversation from "../models/chatConversationModel.js";
import ChatMessage from "../models/chatMessageModel.js";
import DirectMessage from "../models/directMessageModel.js";

const MAX_MESSAGE_LENGTH = 2000;

class ChatMessageError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

const validateMessage = (value) => {
  const message = typeof value === "string" ? value.trim() : "";
  if (!message) {
    throw new ChatMessageError(400, "Message cannot be empty");
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    throw new ChatMessageError(
      400,
      `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer`,
    );
  }

  return message;
};

const serializeMessage = (record, userId) => ({
  id: record.id,
  conversationId: record.conversationId || null,
  userId: record.userId,
  senderName: record.sender?.name,
  message: record.message,
  createdAt: record.createdAt,
  isMine: record.userId === userId,
});

const createGroupMessage = async (userId, value) => {
  const message = validateMessage(value);
  const record = await ChatMessage.create({ userId, message });
  await record.reload({
    include: [{ association: "sender", attributes: ["name"] }],
  });

  return {
    record,
    data: serializeMessage(record, userId),
    recipientUserIds: null,
  };
};

const createDirectMessage = async (userId, conversationId, value) => {
  const message = validateMessage(value);
  const parsedConversationId = Number(conversationId);
  if (!Number.isSafeInteger(parsedConversationId) || parsedConversationId <= 0) {
    throw new ChatMessageError(400, "Invalid conversation");
  }

  let transaction;
  try {
    transaction = await sequelize.transaction();
    const conversation = await ChatConversation.findOne({
      where: {
        id: parsedConversationId,
        [Op.or]: [{ userOneId: userId }, { userTwoId: userId }],
      },
      transaction,
    });
    if (!conversation) {
      throw new ChatMessageError(404, "Conversation not found");
    }

    const record = await DirectMessage.create(
      {
        conversationId: conversation.id,
        userId,
        message,
      },
      { transaction },
    );
    await record.reload({
      include: [{ association: "sender", attributes: ["name"] }],
      transaction,
    });
    await conversation.update({ updatedAt: new Date() }, { transaction });
    await transaction.commit();

    return {
      record,
      data: serializeMessage(record, userId),
      recipientUserIds: [conversation.userOneId, conversation.userTwoId],
    };
  } catch (error) {
    if (transaction && !transaction.finished) {
      await transaction.rollback();
    }
    throw error;
  }
};

const createChatMessage = async (userId, payload) => {
  if (typeof payload !== "object" || payload === null) {
    throw new ChatMessageError(400, "Invalid message");
  }

  if (payload.conversationId === null) {
    return createGroupMessage(userId, payload.message);
  }

  return createDirectMessage(userId, payload.conversationId, payload.message);
};

export {
  ChatMessageError,
  createChatMessage,
  createDirectMessage,
  createGroupMessage,
};
