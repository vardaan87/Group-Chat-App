import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import User from "./userModel.js";

const ArchivedChat = sequelize.define(
  "ArchivedChat",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: User, key: "id" },
      onDelete: "CASCADE",
    },
    message: { type: DataTypes.TEXT, allowNull: false },
  },
  {
    tableName: "ArchivedChat",
    indexes: [
      { fields: ["createdAt", "id"] },
      { fields: ["userId", "createdAt"] },
    ],
  },
);

ArchivedChat.belongsTo(User, { foreignKey: "userId", as: "sender" });

export default ArchivedChat;
