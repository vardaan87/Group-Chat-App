# LittleTalk Group Chat

LittleTalk is a browser-based group chat application with private conversations, custom groups, real-time messaging, media sharing, account management, and unread indicators. Express serves the frontend and API; Socket.IO handles live chat events.

## Features

- Account signup and login with token-based authentication.
- Password reset and verified email change flows through Brevo.
- Shared community chat and private one-to-one conversations.
- Custom groups with member lists, member invites, creator-only member removal and group deletion, and leave-group support. When the creator leaves, ownership moves to a remaining member; leaving the last member deletes the group.
- Live chat and group updates through authenticated Socket.IO connections, with REST fallbacks for messages.
- Image, video, and file attachments stored in private Amazon S3. Chat history uses short-lived signed download URLs.
- Unread indicators, read state, message search, emoji picker, and responsive chat layout.
- Automatic archiving of shared community messages older than 24 hours.

## Technology

- Node.js, Express 5, and browser JavaScript
- MySQL and Sequelize
- Socket.IO
- Amazon S3 through AWS SDK v3
- Brevo for transactional email

## Requirements

- Node.js 18 or newer
- MySQL
- npm
- An S3 bucket and AWS credentials if you want to use attachments
- A Brevo API key if you want to use email verification and password reset

## Setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Create a MySQL database named `group_chat`. The connection is currently configured in [`config/database.js`](config/database.js); update its host, database name, username, and password for your local MySQL installation.

3. Create a `.env` file in the project root. The server loads it at startup. Set the values for the features you plan to use:

   ```dotenv
   PORT=3000
   JWT_SECRET_KEY=replace_with_a_long_random_secret
   PASSWORD_RESET_SECRET=replace_with_another_long_random_secret
   EMAIL_USER=your_verified_sender@example.com
   BREVO_API_KEY=your_brevo_api_key
   CHAT_ARCHIVE_TIME_ZONE=Asia/Kolkata
   ```

   `JWT_SECRET_KEY` is required for login tokens and Socket.IO authentication. `PASSWORD_RESET_SECRET`, `EMAIL_USER`, and `BREVO_API_KEY` are used by account recovery and email-change flows.

4. To enable attachments, configure a private S3 bucket and add these values to `.env`:

   ```dotenv
   AWS_S3_BUCKET=your_private_bucket_name
   AWS_REGION=your_bucket_region
   CHAT_MEDIA_SIGNING_KEY=replace_with_at_least_32_random_characters
   ```

   The AWS SDK uses its standard credential provider chain. For local development, set `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` in `.env`; in AWS, prefer an attached IAM role. Grant access only to the bucket's `chat-media/` prefix. Keep the bucket's public access blocked.

5. Start the server:

   ```sh
   npm start
   ```

   Open `http://localhost:3000`. The server synchronizes Sequelize models at startup, then starts listening. `nodemon` restarts the server when watched files change.

## Project structure

```text
config/       Database and Brevo setup
controllers/  HTTP request handlers
middlewares/  Authentication middleware
models/       Sequelize models for users, messages, groups, and read state
public/       HTML, CSS, and browser JavaScript
routes/       Express API routes
services/     Chat messages, media, and archiving logic
socket-io/    Socket.IO authentication and event handlers
server.js     Express, database, archive scheduler, and Socket.IO startup
```

## API overview

Signup, login, password reset, OTP verification, and password reset completion are public. Other API routes require a bearer token in the `Authorization` header.

| Area | Routes |
| --- | --- |
| Authentication | `POST /api/signup`, `/api/login`, `/api/resetpass`, `/api/verify-otp`, `/api/reset-password` |
| Profile | `GET /api/profile`, `PATCH /api/profile/name`, `PATCH /api/profile/password`, `POST /api/profile/email/request`, `POST /api/profile/email/verify` |
| Shared chat | `GET /api/messages`, `POST /api/messages` |
| Private chats | `GET /api/users`, `GET /api/conversations`, `POST /api/conversations`, `GET|POST /api/conversations/:conversationId/messages` |
| Groups | `GET|POST /api/groups`, `DELETE /api/groups/:groupId`, `POST /api/groups/:groupId/members`, `POST /api/groups/:groupId/leave`, `GET /api/groups/:groupId/members`, `DELETE /api/groups/:groupId/members/:userId`, `GET|POST /api/groups/:groupId/messages` |
| Read state | `GET /api/unread`, `POST /api/read-state` |
| Media | `POST /api/media`, `DELETE /api/media` |

## Socket.IO events

Sockets authenticate with the same bearer token, sent in the Socket.IO `auth.token` field. Important events include:

- Shared chat: `chat:send` and `chat:message`.
- Private chat rooms: `join_room` and `new_message`.
- Group rooms: `group:join`, `group:leave`, `group:send`, and `group:message`.
- Membership updates: `group:added`, `group:updated`, and `group:removed`.

The server verifies group membership before joining a group room or accepting a message. Group creation, member addition, removal, and deletion notify connected users so their lists and rooms update without a page refresh.

## Media storage notes

- Uploads are limited to one file of 25 MB per request.
- Images and common video formats can be previewed; other files download as attachments.
- Signed media URLs expire after one hour.
- Deleting a media message removes it from chat history but does not delete its S3 object. Configure an S3 lifecycle rule if you want old, unreferenced objects removed.
- S3 CORS should allow `GET` and `HEAD` from the exact origin serving the app. Uploads go through the app server, so browser `PUT` access to S3 is not needed.

## Message archiving

At midnight in `CHAT_ARCHIVE_TIME_ZONE` (defaults to `Asia/Kolkata`), the running server moves shared community messages older than 24 hours from `ChatMessage` to `ArchivedChat` in batches of 500. The archive preserves message IDs and timestamps. This job does not archive private conversation or custom group messages. The server process must remain running for the scheduled job to execute.
