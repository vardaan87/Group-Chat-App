import { Op } from "sequelize";
import ChatConversation from "../../models/chatConversationModel.js";
import {
  ChatMessageError,
  createDirectMessage,
} from "../../services/chatMessageService.js";
import { broadcastMessage } from "./chat.js";
import ChatGroupMessage from "../../models/chatGroupMessageModel.js";
import {
  broadcastGroupMessage,
  getGroupMemberUserIds,
  groupRoom,
  isMember,
} from "../../controllers/groupController.js";

let personalChatServer;

const initializePersonalChat = (io) => {
  personalChatServer = io;
};

const conversationRoom = (conversationId) => `conversation:${conversationId}`;

const parseConversationId = (payload) => {
  const value =
    typeof payload === "object" && payload !== null
      ? (payload.conversationId ?? payload.room)
      : payload;
  const conversationId = Number(value);
  if (!Number.isSafeInteger(conversationId) || conversationId <= 0) {
    return null;
  }

  return conversationId;
};

const findParticipantConversation = (conversationId, userId) =>
  ChatConversation.findOne({
    where: {
      id: conversationId,
      [Op.or]: [{ userOneId: userId }, { userTwoId: userId }],
    },
  });

const registerPersonalChatHandlers = (socket) => {
  const userId = socket.data.userId;

  socket.on("join_room", async (payload, acknowledge) => {
    const respond =
      typeof acknowledge === "function" ? acknowledge : () => {};

    try {
      const conversationId = parseConversationId(payload);
      if (!conversationId) {
        respond({
          success: false,
          message: "Invalid conversation",
          status: 400,
        });
        return;
      }

      const conversation = await findParticipantConversation(
        conversationId,
        userId,
      );
      if (!conversation) {
        respond({
          success: false,
          message: "Conversation not found",
          status: 404,
        });
        return;
      }

      socket.join(conversationRoom(conversation.id));
      respond({
        success: true,
        data: { conversationId: conversation.id },
      });
    } catch (error) {
      console.error("Unable to join personal chat room:", error);
      respond({
        success: false,
        message: "Unable to join conversation",
        status: 500,
      });
    }
  });

  socket.on("leave_room", async (payload, acknowledge) => {
    const respond = typeof acknowledge === "function" ? acknowledge : () => {};
    try {
      const conversationId = parseConversationId(payload);
      if (!conversationId || !(await findParticipantConversation(conversationId, userId))) {
        respond({ success: false, message: "Conversation not found", status: 404 });
        return;
      }
      await socket.leave(conversationRoom(conversationId));
      respond({ success: true, data: { conversationId } });
    } catch (error) {
      console.error("Unable to leave personal chat room:", error);
      respond({ success: false, message: "Unable to leave conversation", status: 500 });
    }
  });

  socket.on("new_message", async (payload, acknowledge) => {
    const respond =
      typeof acknowledge === "function" ? acknowledge : () => {};

    try {
      const result = await createDirectMessage(
        userId,
        parseConversationId(payload),
        payload?.message,
      );
      broadcastMessage(result.record, result.recipientUserIds);

      personalChatServer
        ?.to(conversationRoom(result.record.conversationId))
        .emit("new_message", {
          id: result.record.id,
          conversationId: result.record.conversationId || null,
          userId: result.record.userId,
          senderName: result.record.sender?.name,
          message: result.record.message,
          createdAt: result.record.createdAt,
        });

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

      console.error("Unable to save personal message over Socket.IO:", error);
      respond({
        success: false,
        message: "Unable to save chat message",
        status: 500,
      });
    }
  });

  socket.on("group:join", async (payload, acknowledge) => {
    const respond = typeof acknowledge === "function" ? acknowledge : () => {};
    const groupId = Number(payload?.groupId);
    if (!Number.isSafeInteger(groupId) || !(await isMember(groupId, userId))) {
      respond({ success: false, message: "Group not found", status: 404 });
      return;
    }
    await socket.join(groupRoom(groupId));
    respond({ success: true, data: { groupId } });
  });

  socket.on("group:leave", async (payload, acknowledge) => {
    const respond = typeof acknowledge === "function" ? acknowledge : () => {};
    const groupId = Number(payload?.groupId);
    if (!Number.isSafeInteger(groupId) || !(await isMember(groupId, userId))) {
      respond({ success: false, message: "Group not found", status: 404 });
      return;
    }
    await socket.leave(groupRoom(groupId));
    respond({ success: true, data: { groupId } });
  });

  socket.on("group:send", async (payload, acknowledge) => {
    const respond = typeof acknowledge === "function" ? acknowledge : () => {};
    try {
      const groupId = Number(payload?.groupId);
      const message = typeof payload?.message === "string" ? payload.message.trim() : "";
      if (!Number.isSafeInteger(groupId) || !message || message.length > 2000) {
        respond({ success: false, message: "Invalid group message", status: 400 });
        return;
      }
      if (!(await isMember(groupId, userId))) {
        respond({ success: false, message: "Group not found", status: 404 });
        return;
      }
      const memberUserIds = await getGroupMemberUserIds(groupId);
      const record = await ChatGroupMessage.create({ groupId, userId, message });
      await record.reload({ include: [{ association: "sender", attributes: ["name"] }] });
      const data = { id: record.id, groupId, userId, senderName: record.sender?.name, message, createdAt: record.createdAt };
      broadcastGroupMessage(personalChatServer, groupId, memberUserIds, data);
      respond({ success: true, data: { ...data, isMine: true } });
    } catch (error) {
      console.error("Unable to send group message over Socket.IO:", error);
      respond({ success: false, message: "Unable to send group message", status: 500 });
    }
  });
};

export { initializePersonalChat, registerPersonalChatHandlers };
