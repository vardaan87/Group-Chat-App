import multer from "multer";
import { Op } from "sequelize";
import ChatConversation from "../models/chatConversationModel.js";
import ChatGroupMessage from "../models/chatGroupMessageModel.js";
import ChatMessage from "../models/chatMessageModel.js";
import ArchivedChat from "../models/archivedChatModel.js";
import DirectMessage from "../models/directMessageModel.js";
import { createDirectMessage } from "../services/chatMessageService.js";
import {
  deleteChatMedia,
  encodeMediaMessage,
  parseMediaMessage,
  serializeMediaContent,
  uploadChatMedia,
} from "../services/chatMediaService.js";
import {
  getGroupMemberUserIds,
  groupRoom,
  isMember,
} from "./groupController.js";

const MAX_MEDIA_SIZE = 25 * 1024 * 1024;
const getStorageErrorMessage = (error) => {
  const code = error.name || error.Code;
  const message = error.message || "";
  if (
    /Region not accepted|PermanentRedirect|AuthorizationHeaderMalformed/.test(
      `${code} ${message}`,
    )
  ) {
    return "S3 region mismatch. Set AWS_REGION to the exact region code shown in your bucket settings and restart the server.";
  }
  if (code === "NoSuchBucket" || /AWS_S3_BUCKET is not configured/.test(message)) {
    return "The configured S3 bucket was not found. Check AWS_S3_BUCKET and the bucket name.";
  }
  if (
    code === "AccessDenied" ||
    error.$metadata?.httpStatusCode === 403
  ) {
    return "S3 denied this upload. Check that the server's IAM credentials allow s3:PutObject for the bucket's chat-media/ prefix.";
  }
  if (
    code === "InvalidAccessKeyId" ||
    code === "SignatureDoesNotMatch" ||
    code === "CredentialsProviderError"
  ) {
    return "AWS credentials were rejected. Check the server's AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY.";
  }
  if (/AWS_REGION is not configured/.test(message)) {
    return "Set AWS_REGION to the exact region code shown in your S3 bucket settings, then restart the server.";
  }
  if (/Timeout|Networking|ECONNRESET|ETIMEDOUT/.test(`${code} ${message}`)) {
    return "The connection to S3 failed temporarily. Please retry the upload.";
  }
  return "S3 could not store this file. Check the server logs and AWS bucket configuration.";
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_MEDIA_SIZE,
    files: 1,
    fields: 3,
    fieldSize: 8 * 1024,
  },
});

const receiveMedia = (req, res, next) => {
  upload.single("file")(req, res, (error) => {
    if (!error) {
      next();
      return;
    }
    if (error instanceof multer.MulterError) {
      const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      res.status(status).json({
        success: false,
        message:
          status === 413
            ? "Files must be 25 MB or smaller"
            : "Unable to process the uploaded file",
      });
      return;
    }
    console.error("Unable to receive uploaded media:", error);
    res.status(500).json({ success: false, message: "Unable to upload media" });
  });
};

const parseTargetId = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : NaN;
};

const serializeRecord = async (record, userId, target) => ({
  ...target,
  id: record.id,
  userId: record.userId,
  senderName: record.sender?.name,
  ...(await serializeMediaContent(record.message)),
  createdAt: record.createdAt,
  isMine: record.userId === userId,
});

const uploadMedia = async (req, res) => {
  if (!req.file || req.file.size === 0) {
    return res.status(400).json({ success: false, message: "Choose a file to send" });
  }

  const groupId = parseTargetId(req.body?.groupId);
  const conversationId = parseTargetId(req.body?.conversationId);
  const caption =
    typeof req.body?.caption === "string" ? req.body.caption.trim() : "";
  if (
    Number.isNaN(groupId) ||
    Number.isNaN(conversationId) ||
    (groupId !== null && conversationId !== null) ||
    caption.length > 1200
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid media message or caption (maximum 1200 characters)",
    });
  }

  const userId = req.user.id;
  let conversation;
  try {
    if (groupId !== null) {
      if (!(await isMember(groupId, userId))) {
        return res.status(404).json({ success: false, message: "Group not found" });
      }
    } else if (conversationId !== null) {
      conversation = await ChatConversation.findOne({
        where: {
          id: conversationId,
          [Op.or]: [{ userOneId: userId }, { userTwoId: userId }],
        },
      });
      if (!conversation) {
        return res
          .status(404)
          .json({ success: false, message: "Conversation not found" });
      }
    }
  } catch (error) {
    console.error("Unable to verify media conversation:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to verify the chat" });
  }

  let media;
  let mediaMessagePersisted = false;
  try {
    media = await uploadChatMedia(req.file, caption);
  } catch (error) {
    console.error("Unable to upload media to S3:", error);
    return res.status(502).json({
      success: false,
      message: getStorageErrorMessage(error),
    });
  }

  try {
    const storedMessage = encodeMediaMessage(media);
    if (storedMessage.length > 2000) {
      await deleteChatMedia(media.key);
      media = null;
      return res.status(400).json({
        success: false,
        message: "Use a shorter caption or file name",
      });
    }
    let record;
    let memberUserIds;

    if (groupId !== null) {
      if (!(await isMember(groupId, userId))) {
        await deleteChatMedia(media.key);
        return res.status(404).json({ success: false, message: "Group not found" });
      }
      memberUserIds = await getGroupMemberUserIds(groupId);
      record = await ChatGroupMessage.create({
        groupId,
        userId,
        message: storedMessage,
      });
      mediaMessagePersisted = true;
      await record.reload({
        include: [{ association: "sender", attributes: ["name"] }],
      });
    } else if (conversationId !== null) {
      const result = await createDirectMessage(
        userId,
        conversationId,
        storedMessage,
      );
      record = result.record;
      mediaMessagePersisted = true;
      memberUserIds = [conversation.userOneId, conversation.userTwoId];
    } else {
      record = await ChatMessage.create({ userId, message: storedMessage });
      mediaMessagePersisted = true;
      await record.reload({
        include: [{ association: "sender", attributes: ["name"] }],
      });
    }

    const target =
      groupId !== null
        ? { groupId }
        : { conversationId: conversationId ?? null };
    const data = await serializeRecord(record, userId, target);
    const broadcastData = { ...data };
    delete broadcastData.isMine;
    const io = req.app.get("io");
    if (groupId !== null) {
      io?.to([
        groupRoom(groupId),
        ...memberUserIds.map((id) => `user:${id}`),
      ]).emit("group:message", broadcastData);
    } else if (conversationId !== null) {
      io?.to(memberUserIds.map((id) => `user:${id}`)).emit("chat:message", broadcastData);
    } else {
      io?.emit("chat:message", broadcastData);
    }

    return res.status(201).json({ success: true, data });
  } catch (error) {
    if (media && !mediaMessagePersisted) {
      try {
        await deleteChatMedia(media.key);
      } catch (cleanupError) {
        console.error("Unable to remove an unshared chat upload:", cleanupError);
      }
    }
    console.error("Unable to upload and share media:", error);
    return res.status(500).json({
      success: false,
      message: /CHAT_MEDIA_SIGNING_KEY/.test(error.message || "")
        ? "Set a persistent CHAT_MEDIA_SIGNING_KEY with at least 32 characters, then restart the server."
        : "Unable to upload and share this file",
    });
  }
};

const deleteMediaMessage = async (req, res) => {
  const messageId = parseTargetId(req.body?.messageId);
  const groupId = parseTargetId(req.body?.groupId);
  const conversationId = parseTargetId(req.body?.conversationId);
  if (
    messageId === null ||
    Number.isNaN(messageId) ||
    Number.isNaN(groupId) ||
    Number.isNaN(conversationId) ||
    (groupId !== null && conversationId !== null)
  ) {
    return res.status(400).json({ success: false, message: "Invalid media message" });
  }

  try {
    const userId = req.user.id;
    let record;
    let memberUserIds;
    let target;

    if (groupId !== null) {
      if (!(await isMember(groupId, userId))) {
        return res.status(404).json({ success: false, message: "Media message not found" });
      }
      record = await ChatGroupMessage.findOne({
        where: { id: messageId, groupId, userId },
      });
      memberUserIds = await getGroupMemberUserIds(groupId);
      target = { groupId };
    } else if (conversationId !== null) {
      const conversation = await ChatConversation.findOne({
        where: {
          id: conversationId,
          [Op.or]: [{ userOneId: userId }, { userTwoId: userId }],
        },
      });
      if (!conversation) {
        return res.status(404).json({ success: false, message: "Media message not found" });
      }
      record = await DirectMessage.findOne({
        where: { id: messageId, conversationId, userId },
      });
      memberUserIds = [conversation.userOneId, conversation.userTwoId];
      target = { conversationId };
    } else {
      record =
        (await ChatMessage.findOne({
          where: { id: messageId, userId },
        })) ||
        (await ArchivedChat.findOne({
          where: { id: messageId, userId },
        }));
      target = { conversationId: null };
    }

    if (!record || !parseMediaMessage(record.message)) {
      return res.status(404).json({ success: false, message: "Media message not found" });
    }

    await record.destroy();
    const data = { id: record.id, ...target };
    const io = req.app.get("io");
    if (groupId !== null) {
      io?.to([
        groupRoom(groupId),
        ...memberUserIds.map((id) => `user:${id}`),
      ]).emit("group:message:deleted", data);
    } else if (conversationId !== null) {
      io?.to(memberUserIds.map((id) => `user:${id}`))
        .emit("chat:message:deleted", data);
    } else {
      io?.emit("chat:message:deleted", data);
    }

    return res.json({ success: true, data });
  } catch (error) {
    console.error("Unable to remove media message from chat:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to remove media message" });
  }
};

export {
  deleteMediaMessage,
  receiveMedia,
  serializeRecord,
  uploadMedia,
};
