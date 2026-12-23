import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import User from "./userModel.js";
import ChatGroup from "./chatGroupModel.js";

const ChatGroupMessage = sequelize.define("ChatGroupMessage", {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  groupId: { type: DataTypes.INTEGER, allowNull: false, references: { model: ChatGroup, key: "id" }, onDelete: "CASCADE" },
  userId: { type: DataTypes.INTEGER, allowNull: false, references: { model: User, key: "id" }, onDelete: "CASCADE" },
  message: { type: DataTypes.TEXT, allowNull: false },
}, { indexes: [{ fields: ["groupId", "createdAt"] }] });

ChatGroupMessage.belongsTo(User, { foreignKey: "userId", as: "sender" });
export default ChatGroupMessage;
