import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import User from "./userModel.js";
import ChatGroup from "./chatGroupModel.js";

const ChatGroupMember = sequelize.define("ChatGroupMember", {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  groupId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: ChatGroup, key: "id" },
    onDelete: "CASCADE",
  },
  userId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: User, key: "id" },
    onDelete: "CASCADE",
  },
}, { indexes: [{ unique: true, fields: ["groupId", "userId"] }] });

ChatGroup.hasMany(ChatGroupMember, { foreignKey: "groupId", as: "members" });
ChatGroupMember.belongsTo(ChatGroup, { foreignKey: "groupId", as: "group" });
ChatGroupMember.belongsTo(User, { foreignKey: "userId", as: "user" });
export default ChatGroupMember;
