import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import User from "./userModel.js";

const ChatConversation = sequelize.define(
  "ChatConversation",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    userOneId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: User, key: "id" },
      onDelete: "CASCADE",
    },
    userTwoId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: User, key: "id" },
      onDelete: "CASCADE",
    },
  },
  {
    indexes: [{ unique: true, fields: ["userOneId", "userTwoId"] }],
  },
);

ChatConversation.belongsTo(User, {
  foreignKey: "userOneId",
  as: "participantOne",
});
ChatConversation.belongsTo(User, {
  foreignKey: "userTwoId",
  as: "participantTwo",
});

export default ChatConversation;
