import { Op } from "sequelize";
import sequelize from "../config/database.js";
import ChatGroup from "../models/chatGroupModel.js";
import ChatGroupMember from "../models/chatGroupMemberModel.js";
import ChatGroupMessage from "../models/chatGroupMessageModel.js";
import User from "../models/userModel.js";

const isMember = (groupId, userId) => ChatGroupMember.findOne({ where: { groupId, userId } });
const groupRoom = (groupId) => `group:${groupId}`;

const listGroups = async (req, res) => {
  try {
    const memberships = await ChatGroupMember.findAll({ where: { userId: req.user.id }, include: [{ model: ChatGroup, as: "group" }], order: [[{ model: ChatGroup, as: "group" }, "updatedAt", "DESC"]] });
    return res.json({ success: true, data: memberships.map(({ group }) => group) });
  } catch (error) {
    console.error("Unable to list groups:", error);
    return res.status(500).json({ success: false, message: "Unable to load groups" });
  }
};

const createGroup = async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const memberIds = Array.isArray(req.body?.memberIds) ? [...new Set(req.body.memberIds)] : [];
  if (!name || name.length > 80 || memberIds.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
    return res.status(400).json({ success: false, message: "Enter a group name and valid members" });
  }
  try {
    const userIds = [...new Set([req.user.id, ...memberIds])];
    const foundUsers = await User.count({ where: { id: { [Op.in]: userIds } } });
    if (foundUsers !== userIds.length) return res.status(404).json({ success: false, message: "One or more users were not found" });
    const result = await sequelize.transaction(async (transaction) => {
      const group = await ChatGroup.create({ name, createdBy: req.user.id }, { transaction });
      await ChatGroupMember.bulkCreate(userIds.map((userId) => ({ groupId: group.id, userId })), { transaction });
      return group;
    });
    const io = req.app.get("io");
    for (const userId of userIds) {
      io?.to(`user:${userId}`).emit("group:added", result.toJSON());
    }
    return res.status(201).json({ success: true, data: result });
  } catch (error) {
    console.error("Unable to create group:", error);
    return res.status(500).json({ success: false, message: "Unable to create group" });
  }
};

const listGroupMessages = async (req, res) => {
  try {
    const groupId = Number(req.params.groupId);
    if (!Number.isSafeInteger(groupId) || !(await isMember(groupId, req.user.id))) return res.status(404).json({ success: false, message: "Group not found" });
    const records = await ChatGroupMessage.findAll({ where: { groupId }, include: [{ association: "sender", attributes: ["name"] }], order: [["createdAt", "ASC"], ["id", "ASC"]] });
    return res.json({ success: true, data: records.map((record) => ({ id: record.id, groupId, userId: record.userId, senderName: record.sender?.name, message: record.message, createdAt: record.createdAt, isMine: record.userId === req.user.id })) });
  } catch (error) {
    console.error("Unable to load group messages:", error);
    return res.status(500).json({ success: false, message: "Unable to load group messages" });
  }
};

const createGroupMessage = async (req, res) => {
  try {
    const groupId = Number(req.params.groupId);
    if (!Number.isSafeInteger(groupId) || !(await isMember(groupId, req.user.id))) return res.status(404).json({ success: false, message: "Group not found" });
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!message || message.length > 2000) return res.status(400).json({ success: false, message: "Message must contain 1 to 2000 characters" });
    const record = await ChatGroupMessage.create({ groupId, userId: req.user.id, message });
    await record.reload({ include: [{ association: "sender", attributes: ["name"] }] });
    req.app.get("io")?.to(groupRoom(groupId)).emit("group:message", { id: record.id, groupId, userId: record.userId, senderName: record.sender?.name, message, createdAt: record.createdAt });
    return res.status(201).json({ success: true, data: { id: record.id, groupId, userId: record.userId, senderName: record.sender?.name, message, createdAt: record.createdAt, isMine: true } });
  } catch (error) {
    console.error("Unable to send group message:", error);
    return res.status(500).json({ success: false, message: "Unable to send group message" });
  }
};

export { createGroup, createGroupMessage, isMember, listGroupMessages, listGroups, groupRoom };
