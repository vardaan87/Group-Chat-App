import { Op } from "sequelize";
import sequelize from "../config/database.js";
import ChatConversation from "../models/chatConversationModel.js";
import ChatMessage from "../models/chatMessageModel.js";
import ChatReadState from "../models/chatReadStateModel.js";
import DirectMessage from "../models/directMessageModel.js";
import User from "../models/userModel.js";
import { broadcastMessage } from "../config/chatSocket.js";

const MAX_MESSAGE_LENGTH = 2000;
const GROUP_CONVERSATION_KEY = "group";
const conversationIncludes = [
  { association: "participantOne", attributes: ["id", "name"] },
  { association: "participantTwo", attributes: ["id", "name"] },
];

const serializeConversation = (conversation, userId) => {
  const otherUser =
    conversation.userOneId === userId
      ? conversation.participantTwo
      : conversation.participantOne;

  return {
    id: conversation.id,
    otherUser,
    updatedAt: conversation.updatedAt,
  };
};

const listUsers = async (req, res) => {
  try {
    const users = await User.findAll({
      attributes: ["id", "name"],
      where: { id: { [Op.ne]: req.user.id } },
      order: [["name", "ASC"]],
    });

    return res.json({ success: true, data: users });
  } catch (error) {
    console.error("Unable to load users:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to load users" });
  }
};

const listConversations = async (req, res) => {
  try {
    const conversations = await ChatConversation.findAll({
      where: {
        [Op.or]: [{ userOneId: req.user.id }, { userTwoId: req.user.id }],
      },
      include: conversationIncludes,
      order: [["updatedAt", "DESC"]],
    });

    return res.json({
      success: true,
      data: conversations.map((conversation) =>
        serializeConversation(conversation, req.user.id),
      ),
    });
  } catch (error) {
    console.error("Unable to load conversations:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to load conversations" });
  }
};

const createConversation = async (req, res) => {
  const otherUserId = req.body?.userId;
  if (!Number.isInteger(otherUserId) || otherUserId === req.user.id) {
    return res
      .status(400)
      .json({ success: false, message: "Choose another registered user" });
  }

  try {
    const otherUser = await User.findByPk(otherUserId, {
      attributes: ["id", "name"],
    });
    if (!otherUser) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const userOneId = Math.min(req.user.id, otherUserId);
    const userTwoId = Math.max(req.user.id, otherUserId);
    const [conversation] = await ChatConversation.findOrCreate({
      where: { userOneId, userTwoId },
      defaults: { userOneId, userTwoId },
    });
    await conversation.reload({ include: conversationIncludes });

    return res.status(200).json({
      success: true,
      data: serializeConversation(conversation, req.user.id),
    });
  } catch (error) {
    console.error("Unable to create conversation:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to create conversation" });
  }
};

const findConversationForUser = async (conversationId, userId) => {
  const parsedId = Number(conversationId);
  if (!Number.isSafeInteger(parsedId) || parsedId <= 0) {
    return null;
  }

  return ChatConversation.findOne({
    where: {
      id: parsedId,
      [Op.or]: [{ userOneId: userId }, { userTwoId: userId }],
    },
  });
};

const getUnreadConversations = async (req, res) => {
  try {
    const userId = req.user.id;
    const readStates = await ChatReadState.findAll({
      where: { userId },
      attributes: ["conversationKey", "lastReadMessageId"],
    });
    const readCursors = new Map(
      readStates.map((state) => [
        state.conversationKey,
        Number(state.lastReadMessageId),
      ]),
    );

    const latestUnreadGroupMessage = await ChatMessage.findOne({
      attributes: ["id"],
      where: {
        userId: { [Op.ne]: userId },
        id: { [Op.gt]: readCursors.get(GROUP_CONVERSATION_KEY) || 0 },
      },
    });

    const conversations = await ChatConversation.findAll({
      where: {
        [Op.or]: [{ userOneId: userId }, { userTwoId: userId }],
      },
      attributes: ["id"],
    });
    const directMessageConditions = conversations.map((conversation) => ({
      conversationId: conversation.id,
      userId: { [Op.ne]: userId },
      id: {
        [Op.gt]: readCursors.get(`direct:${conversation.id}`) || 0,
      },
    }));
    const unreadDirectMessages = directMessageConditions.length
      ? await DirectMessage.findAll({
          attributes: ["conversationId"],
          where: { [Op.or]: directMessageConditions },
          group: ["conversationId"],
          raw: true,
        })
      : [];

    return res.json({
      success: true,
      data: {
        group: Boolean(latestUnreadGroupMessage),
        conversationIds: unreadDirectMessages.map(
          (message) => message.conversationId,
        ),
      },
    });
  } catch (error) {
    console.error("Unable to load unread conversations:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to load unread conversations" });
  }
};

const markConversationRead = async (req, res) => {
  const conversationId = req.body?.conversationId;
  let conversationKey = GROUP_CONVERSATION_KEY;
  let latestMessageId;

  if (
    conversationId !== null &&
    (!Number.isSafeInteger(conversationId) || conversationId <= 0)
  ) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid conversation" });
  }

  try {
    if (conversationId === null) {
      latestMessageId = await ChatMessage.max("id");
    } else {
      const conversation = await findConversationForUser(
        conversationId,
        req.user.id,
      );
      if (!conversation) {
        return res
          .status(404)
          .json({ success: false, message: "Conversation not found" });
      }

      conversationKey = `direct:${conversation.id}`;
      latestMessageId = await DirectMessage.max("id", {
        where: { conversationId: conversation.id },
      });
    }

    await ChatReadState.findOrCreate({
      where: { userId: req.user.id, conversationKey },
      defaults: {
        userId: req.user.id,
        conversationKey,
        lastReadMessageId: 0,
      },
    });
    await ChatReadState.update(
      {
        lastReadMessageId: sequelize.fn(
          "GREATEST",
          sequelize.col("lastReadMessageId"),
          latestMessageId || 0,
        ),
      },
      { where: { userId: req.user.id, conversationKey } },
    );

    return res.json({ success: true });
  } catch (error) {
    console.error("Unable to mark conversation as read:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to mark conversation as read" });
  }
};

const listDirectMessages = async (req, res) => {
  try {
    const conversation = await findConversationForUser(
      req.params.conversationId,
      req.user.id,
    );
    if (!conversation) {
      return res
        .status(404)
        .json({ success: false, message: "Conversation not found" });
    }

    const records = await DirectMessage.findAll({
      where: { conversationId: conversation.id },
      attributes: ["id", "conversationId", "userId", "message", "createdAt"],
      include: [{ association: "sender", attributes: ["name"] }],
      order: [
        ["createdAt", "DESC"],
        ["id", "DESC"],
      ],
    });

    return res.json({
      success: true,
      data: records
        .reverse()
        .map((record) => ({
          id: record.id,
          conversationId: record.conversationId,
          userId: record.userId,
          senderName: record.sender?.name,
          message: record.message,
          createdAt: record.createdAt,
          isMine: record.userId === req.user.id,
        })),
    });
  } catch (error) {
    console.error("Unable to load direct messages:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to load direct messages" });
  }
};

const createDirectMessage = async (req, res) => {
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

  let transaction;
  try {
    transaction = await sequelize.transaction();
    const conversation = await findConversationForUser(
      req.params.conversationId,
      req.user.id,
    );
    if (!conversation) {
      await transaction.rollback();
      return res
        .status(404)
        .json({ success: false, message: "Conversation not found" });
    }

    const record = await DirectMessage.create(
      {
        conversationId: conversation.id,
        userId: req.user.id,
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

    broadcastMessage(record, [conversation.userOneId, conversation.userTwoId]);

    return res.status(201).json({
      success: true,
      data: {
        id: record.id,
        conversationId: record.conversationId,
        userId: record.userId,
        senderName: record.sender?.name,
        message: record.message,
        createdAt: record.createdAt,
        isMine: true,
      },
    });
  } catch (error) {
    if (transaction && !transaction.finished) {
      await transaction.rollback();
    }

    console.error("Unable to save direct message:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to save direct message" });
  }
};

export {
  createConversation,
  createDirectMessage,
  getUnreadConversations,
  listConversations,
  listDirectMessages,
  listUsers,
  markConversationRead,
};
