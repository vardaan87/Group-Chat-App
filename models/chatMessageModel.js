import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import User from "./userModel.js";

const ChatMessage = sequelize.define(
  "ChatMessage",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: User, key: "id" },
      onDelete: "CASCADE",
    },
    message: { type: DataTypes.TEXT, allowNull: false },
  },
  {
    indexes: [
      { fields: ["userId", "createdAt"] },
      { fields: ["createdAt"], name: "ChatMessages_created_at_archive_idx" },
    ],
  },
);

ChatMessage.belongsTo(User, { foreignKey: "userId", as: "sender" });

export default ChatMessage;
