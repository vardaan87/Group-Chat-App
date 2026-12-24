import { Op } from "sequelize";
import sequelize from "../config/database.js";
import ArchivedChat from "../models/archivedChatModel.js";
import ChatMessage from "../models/chatMessageModel.js";

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;
const ARCHIVE_BATCH_SIZE = 500;

const ensureChatMessageArchiveIndex = async () => {
  const queryInterface = sequelize.getQueryInterface();
  const tableName = ChatMessage.getTableName();
  const indexes = await queryInterface.showIndex(tableName);
  const hasCreatedAtIndex = indexes.some((index) => {
    const firstField = index.fields?.[0];
    const fieldName =
      typeof firstField === "string"
        ? firstField
        : firstField?.attribute || firstField?.name || firstField?.columnName;
    return fieldName === "createdAt";
  });

  if (hasCreatedAtIndex) return;

  try {
    await queryInterface.addIndex(tableName, ["createdAt"], {
      name: "ChatMessages_created_at_archive_idx",
    });
  } catch (error) {
    const code = error.original?.code || error.parent?.code;
    if (code !== "ER_DUP_KEYNAME") throw error;
  }
};

const archiveOldChatMessages = async (
  cutoff = new Date(Date.now() - DAY_IN_MILLISECONDS),
) => {
  let archivedCount = 0;

  while (true) {
    const batchCount = await sequelize.transaction(async (transaction) => {
      const records = await ChatMessage.findAll({
        attributes: ["id", "userId", "message", "createdAt", "updatedAt"],
        where: { createdAt: { [Op.lt]: cutoff } },
        order: [
          ["createdAt", "ASC"],
          ["id", "ASC"],
        ],
        limit: ARCHIVE_BATCH_SIZE,
        lock: transaction.LOCK.UPDATE,
        transaction,
      });

      if (records.length === 0) return 0;

      const rows = records.map((record) => record.get({ plain: true }));
      await ArchivedChat.bulkCreate(rows, { transaction });
      await ChatMessage.destroy({
        where: { id: records.map((record) => record.id) },
        transaction,
      });

      return records.length;
    });

    archivedCount += batchCount;
    if (batchCount < ARCHIVE_BATCH_SIZE) return archivedCount;
  }
};

export { archiveOldChatMessages, ensureChatMessageArchiveIndex };
