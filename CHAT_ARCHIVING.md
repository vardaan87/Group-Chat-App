# Chat message archiving

The shared-room `ChatMessage` table is kept to messages from the last 24 hours.
Each night at midnight, the server copies older messages in batches of 500 to
the `ArchivedChat` table and deletes those source rows in the same database
transaction. The message IDs and timestamps are preserved, so existing message
history, unread state, and chat-only media deletion continue to work.

The archive job starts after the database is ready and uses UTC by default.
Set `CHAT_ARCHIVE_TIME_ZONE` to an IANA time zone (for example,
`Australia/Sydney`) to choose a different local midnight. The process must
remain running for the scheduled job to fire.

The application creates `ArchivedChat` through Sequelize sync and ensures the
source table has an index on `createdAt` before serving requests. This archive
currently covers the shared-room `ChatMessage` table; direct and custom-group
messages use their own tables and are not moved by this job.
