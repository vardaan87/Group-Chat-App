import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import { v4 as uuidv4 } from "uuid";
import User from "./userModel.js";

const ResetPass = sequelize.define(
  "resetpassword",
  {
    id: { type: DataTypes.UUID, defaultValue: uuidv4, primaryKey: true },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: User, key: "id" },
    },
    otpHash: { type: DataTypes.STRING, allowNull: false },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    attempts: { type: DataTypes.INTEGER, defaultValue: 0 },
    verified: { type: DataTypes.BOOLEAN, defaultValue: false },
  },
  {
    timestamps: true,
  },
);

User.hasMany(ResetPass, { foreignKey: "userId", onDelete: "CASCADE" });
ResetPass.belongsTo(User, { foreignKey: "userId" });

export default ResetPass;
