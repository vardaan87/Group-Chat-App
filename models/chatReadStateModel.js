import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import User from "./userModel.js";

const ChatReadState = sequelize.define(
  "ChatReadState",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: User, key: "id" },
      onDelete: "CASCADE",
    },
    conversationKey: { type: DataTypes.STRING(64), allowNull: false },
    lastReadMessageId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
  },
  {
    indexes: [{ unique: true, fields: ["userId", "conversationKey"] }],
  },
);

export default ChatReadState;
