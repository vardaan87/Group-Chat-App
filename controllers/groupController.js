import { Op } from "sequelize";
import sequelize from "../config/database.js";
import ChatGroup from "../models/chatGroupModel.js";
import ChatGroupMember from "../models/chatGroupMemberModel.js";
import ChatGroupMessage from "../models/chatGroupMessageModel.js";
import User from "../models/userModel.js";
import { serializeMediaContent } from "../services/chatMediaService.js";

const isMember = (groupId, userId) =>
  ChatGroupMember.findOne({ where: { groupId, userId } });
const groupRoom = (groupId) => `group:${groupId}`;

const getGroupMemberUserIds = async (groupId) => {
  const memberships = await ChatGroupMember.findAll({
    where: { groupId },
    attributes: ["userId"],
  });
  return memberships.map(({ userId }) => userId);
};

const broadcastGroupMessage = (io, groupId, memberUserIds, message) => {
  const rooms = [
    groupRoom(groupId),
    ...memberUserIds.map((id) => `user:${id}`),
  ];
  io?.to(rooms).emit("group:message", message);
};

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

const deleteGroup = async (req, res) => {
  const groupId = Number(req.params.groupId);
  if (!Number.isSafeInteger(groupId) || groupId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid group" });
  }

  try {
    const group = await ChatGroup.findByPk(groupId);
    if (!group) return res.status(404).json({ success: false, message: "Group not found" });
    if (Number(group.createdBy) !== Number(req.user.id)) {
      return res.status(403).json({ success: false, message: "Only the group creator can delete this group" });
    }

    const memberUserIds = await getGroupMemberUserIds(groupId);
    await group.destroy();
    const io = req.app.get("io");
    for (const userId of memberUserIds) {
      io?.to(`user:${userId}`).emit("group:removed", { groupId });
    }
    io?.in(groupRoom(groupId)).socketsLeave(groupRoom(groupId));
    return res.json({ success: true, data: { groupId } });
  } catch (error) {
    console.error("Unable to delete group:", error);
    return res.status(500).json({ success: false, message: "Unable to delete group" });
  }
};

const addGroupMembers = async (req, res) => {
  const groupId = Number(req.params.groupId);
  const memberIds = Array.isArray(req.body?.memberIds)
    ? [...new Set(req.body.memberIds)]
    : [];
  if (
    !Number.isSafeInteger(groupId) ||
    groupId <= 0 ||
    memberIds.length === 0 ||
    memberIds.some((id) => !Number.isSafeInteger(id) || id <= 0)
  ) {
    return res.status(400).json({ success: false, message: "Select at least one valid person" });
  }

  try {
    if (!(await isMember(groupId, req.user.id))) {
      return res.status(404).json({ success: false, message: "Group not found" });
    }
    const group = await ChatGroup.findByPk(groupId);
    const foundUsers = await User.count({ where: { id: { [Op.in]: memberIds } } });
    if (foundUsers !== memberIds.length) {
      return res.status(404).json({ success: false, message: "One or more users were not found" });
    }
    const alreadyMembers = await ChatGroupMember.findAll({
      where: { groupId, userId: { [Op.in]: memberIds } },
      attributes: ["userId"],
    });
    const existingIds = new Set(alreadyMembers.map(({ userId }) => userId));
    const newIds = memberIds.filter((id) => !existingIds.has(id));
    if (newIds.length) {
      await ChatGroupMember.bulkCreate(
        newIds.map((userId) => ({ groupId, userId })),
        { ignoreDuplicates: true },
      );
    }
    const io = req.app.get("io");
    for (const userId of newIds) {
      io?.to(`user:${userId}`).emit("group:added", group.toJSON());
    }
    return res.status(200).json({
      success: true,
      data: { group: group.toJSON(), addedMemberIds: newIds },
    });
  } catch (error) {
    console.error("Unable to add group members:", error);
    return res.status(500).json({ success: false, message: "Unable to add people to this group" });
  }
};

const leaveGroup = async (req, res) => {
  const groupId = Number(req.params.groupId);
  if (!Number.isSafeInteger(groupId) || groupId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid group" });
  }

  try {
    const outcome = await sequelize.transaction(async (transaction) => {
      const group = await ChatGroup.findByPk(groupId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!group) return { error: "not-found" };

      const members = await ChatGroupMember.findAll({
        where: { groupId },
        order: [["id", "ASC"]],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      const membership = members.find(
        (member) => Number(member.userId) === Number(req.user.id),
      );
      if (!membership) return { error: "not-member" };

      const remainingMembers = members.filter(
        (member) => member.userId !== req.user.id,
      );
      if (
        Number(group.createdBy) === Number(req.user.id) &&
        remainingMembers.length > 0
      ) {
        await group.update(
          { createdBy: remainingMembers[0].userId },
          { transaction },
        );
      }
      await membership.destroy({ transaction });

      if (remainingMembers.length === 0) {
        await group.destroy({ transaction });
        return { deleted: true, memberIds: [req.user.id] };
      }
      return {
        deleted: false,
        group: group.toJSON(),
        memberIds: remainingMembers.map(({ userId }) => userId),
      };
    });

    if (outcome.error === "not-found" || outcome.error === "not-member") {
      return res.status(404).json({ success: false, message: "Group not found" });
    }

    const io = req.app.get("io");
    io?.to(`user:${req.user.id}`).emit("group:removed", { groupId });
    io?.in(`user:${req.user.id}`).socketsLeave(groupRoom(groupId));
    if (outcome.deleted) {
      io?.in(groupRoom(groupId)).socketsLeave(groupRoom(groupId));
    } else {
      for (const userId of outcome.memberIds) {
        io?.to(`user:${userId}`).emit("group:updated", outcome.group);
      }
    }
    return res.json({
      success: true,
      data: { groupId, deleted: outcome.deleted },
    });
  } catch (error) {
    console.error("Unable to leave group:", error);
    return res.status(500).json({ success: false, message: "Unable to leave group" });
  }
};

const listGroupMembers = async (req, res) => {
  const groupId = Number(req.params.groupId);
  if (!Number.isSafeInteger(groupId) || groupId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid group" });
  }
  try {
    if (!(await isMember(groupId, req.user.id))) {
      return res.status(404).json({ success: false, message: "Group not found" });
    }
    const members = await ChatGroupMember.findAll({
      where: { groupId },
      include: [{ model: User, as: "user", attributes: ["id", "name", "email"] }],
      order: [["id", "ASC"]],
    });
    const group = await ChatGroup.findByPk(groupId, { attributes: ["createdBy"] });
    return res.json({
      success: true,
      data: {
        members: members.map(({ user }) => user),
        createdBy: group.createdBy,
      },
    });
  } catch (error) {
    console.error("Unable to load group members:", error);
    return res.status(500).json({ success: false, message: "Unable to load group members" });
  }
};

const removeGroupMember = async (req, res) => {
  const groupId = Number(req.params.groupId);
  const userId = Number(req.params.userId);
  if (!Number.isSafeInteger(groupId) || groupId <= 0 || !Number.isSafeInteger(userId) || userId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid group member" });
  }
  try {
    const group = await ChatGroup.findByPk(groupId);
    if (!group) return res.status(404).json({ success: false, message: "Group not found" });
    if (Number(group.createdBy) !== Number(req.user.id)) {
      return res.status(403).json({ success: false, message: "Only the group creator can remove members" });
    }
    if (Number(group.createdBy) === userId) {
      return res.status(400).json({ success: false, message: "The group creator cannot be removed" });
    }
    const membership = await ChatGroupMember.findOne({ where: { groupId, userId } });
    if (!membership) return res.status(404).json({ success: false, message: "Group member not found" });
    await membership.destroy();
    const io = req.app.get("io");
    io?.to(`user:${userId}`).emit("group:removed", { groupId });
    io?.in(`user:${userId}`).socketsLeave(groupRoom(groupId));
    return res.json({ success: true, data: { groupId, userId } });
  } catch (error) {
    console.error("Unable to remove group member:", error);
    return res.status(500).json({ success: false, message: "Unable to remove group member" });
  }
};

const listGroupMessages = async (req, res) => {
  try {
    const groupId = Number(req.params.groupId);
    if (!Number.isSafeInteger(groupId) || !(await isMember(groupId, req.user.id))) return res.status(404).json({ success: false, message: "Group not found" });
    const records = await ChatGroupMessage.findAll({ where: { groupId }, include: [{ association: "sender", attributes: ["name"] }], order: [["createdAt", "ASC"], ["id", "ASC"]] });
    const data = await Promise.all(
      records.map(async (record) => ({
        id: record.id,
        groupId,
        userId: record.userId,
        senderName: record.sender?.name,
        ...(await serializeMediaContent(record.message)),
        createdAt: record.createdAt,
        isMine: record.userId === req.user.id,
      })),
    );
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Unable to load group messages:", error);
    return res.status(500).json({ success: false, message: "Unable to load group messages" });
  }
};

const createGroupMessage = async (req, res) => {
  try {
    const groupId = Number(req.params.groupId);
    if (
      !Number.isSafeInteger(groupId) ||
      !(await isMember(groupId, req.user.id))
    ) {
      return res.status(404).json({ success: false, message: "Group not found" });
    }
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!message || message.length > 2000) {
      return res.status(400).json({ success: false, message: "Message must contain 1 to 2000 characters" });
    }
    const memberUserIds = await getGroupMemberUserIds(groupId);
    const record = await ChatGroupMessage.create({ groupId, userId: req.user.id, message });
    await record.reload({ include: [{ association: "sender", attributes: ["name"] }] });
    const data = {
      id: record.id,
      groupId,
      userId: record.userId,
      senderName: record.sender?.name,
      message,
      createdAt: record.createdAt,
    };
    broadcastGroupMessage(req.app.get("io"), groupId, memberUserIds, data);
    return res.status(201).json({
      success: true,
      data: { ...data, isMine: true },
    });
  } catch (error) {
    console.error("Unable to send group message:", error);
    return res.status(500).json({ success: false, message: "Unable to send group message" });
  }
};

export {
  broadcastGroupMessage,
  createGroup,
  createGroupMessage,
  addGroupMembers,
  deleteGroup,
  getGroupMemberUserIds,
  isMember,
  leaveGroup,
  listGroupMembers,
  listGroupMessages,
  listGroups,
  removeGroupMember,
  groupRoom,
};
