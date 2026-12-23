import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import ChatConversation from "./chatConversationModel.js";
import User from "./userModel.js";

const DirectMessage = sequelize.define(
  "DirectMessage",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    conversationId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: ChatConversation, key: "id" },
      onDelete: "CASCADE",
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: User, key: "id" },
      onDelete: "CASCADE",
    },
    message: { type: DataTypes.TEXT, allowNull: false },
  },
  {
    indexes: [{ fields: ["conversationId", "createdAt"] }],
  },
);

DirectMessage.belongsTo(User, { foreignKey: "userId", as: "sender" });

export default DirectMessage;
