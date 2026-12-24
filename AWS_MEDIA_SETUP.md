# AWS media storage setup

The app uploads files to its authenticated `/api/media` endpoint. The server
stores them in a private S3 bucket and sends chat events with short-lived
presigned download URLs. AWS credentials must stay on the server; never put
them in browser code.

## Configure AWS

1. Create an S3 bucket in the AWS region you plan to use. Keep **Block all
   public access** enabled and leave Object Ownership set to bucket-owner
   enforced.
2. Create an IAM policy scoped to that bucket's `chat-media/` object prefix.
   Replace `YOUR_BUCKET_NAME` before saving:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
         "Resource": "arn:aws:s3:::YOUR_BUCKET_NAME/chat-media/*"
       }
     ]
   }
   ```

3. For a server deployed on AWS, attach this policy to its IAM role. For local
   development, you can create an IAM user with programmatic credentials and
   attach the policy; store its access key and secret only in the server's
   environment. The AWS SDK uses its standard credential provider chain.
4. Configure the app's server environment:

   ```text
   AWS_S3_BUCKET=YOUR_BUCKET_NAME
   AWS_REGION=YOUR_BUCKET_REGION
   ```

   Set a persistent, random signing key as well. Media metadata in the chat
   history is authenticated with this key; keep it stable so existing shared
   files remain readable:

   ```text
   CHAT_MEDIA_SIGNING_KEY=YOUR_RANDOM_SECRET
   ```

   Generate one locally with
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
   For local IAM-user credentials, also set `AWS_ACCESS_KEY_ID` and
   `AWS_SECRET_ACCESS_KEY` in your ignored `.env` file. Do not commit these
   values.
5. In the bucket's CORS settings, allow `GET` and `HEAD` from the exact origin
   serving the frontend (for example, `http://localhost:3000`). These methods
   are for browser playback of presigned media URLs. The browser uploads to the
   app server, not directly to S3, so S3 `PUT` CORS access is not needed.
   For local development, the rule can be:

   ```json
   [
     {
       "AllowedHeaders": ["*"],
       "AllowedMethods": ["GET", "HEAD"],
       "AllowedOrigins": ["http://localhost:3000"],
       "ExposeHeaders": ["Content-Length", "Content-Type"],
       "MaxAgeSeconds": 3000
     }
   ]
   ```

## Limits and access

Uploads are limited to one file of 25 MB per request. Images and common video
formats can be previewed inline; other files are served as downloads. Media
history is persisted with the chat messages, and download URLs expire after one
hour. The API checks group membership or direct-conversation participation
before accepting an upload.

Removing an attachment from a chat deletes only its chat message. It does not
delete the S3 object; use an S3 lifecycle rule if you later want automatic
cleanup of objects no longer referenced by chat messages.
