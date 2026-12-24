import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

const MEDIA_MESSAGE_PREFIX = "__CHAT_MEDIA_V1__:";
const MEDIA_URL_EXPIRATION_SECONDS = 60 * 60;
const INLINE_MEDIA_TYPES = new Set([
  "image/avif",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/quicktime",
  "video/webm",
]);

let s3Client;

const getBucket = () => {
  const bucket = process.env.AWS_S3_BUCKET?.trim();
  if (!bucket) {
    throw new Error("AWS_S3_BUCKET is not configured");
  }
  return bucket;
};

const getS3Client = () => {
  if (!s3Client) {
    const region = process.env.AWS_REGION?.trim();
    if (!region) {
      throw new Error("AWS_REGION is not configured");
    }
    s3Client = new S3Client({ region, maxAttempts: 4 });
  }
  return s3Client;
};

const getSigningKey = () => {
  const key = process.env.CHAT_MEDIA_SIGNING_KEY;
  if (!key || key.length < 32) {
    throw new Error("CHAT_MEDIA_SIGNING_KEY must contain at least 32 characters");
  }
  return key;
};

const sanitizeFileName = (value) => {
  const name = value
    .replace(/[\\/\u0000-\u001f\u007f]/g, "_")
    .trim()
    .slice(0, 200);
  return name || "attachment";
};

const normalizeContentType = (value) => {
  const contentType = typeof value === "string" ? value.toLowerCase() : "";
  return INLINE_MEDIA_TYPES.has(contentType)
    ? contentType
    : "application/octet-stream";
};

const encodeMediaMessage = (media) => {
  const payload = JSON.stringify(media);
  const signature = createHmac("sha256", getSigningKey())
    .update(payload)
    .digest("hex");
  return `${MEDIA_MESSAGE_PREFIX}${payload}.${signature}`;
};

const parseMediaMessage = (message) => {
  if (typeof message !== "string" || !message.startsWith(MEDIA_MESSAGE_PREFIX)) {
    return null;
  }

  const signedPayload = message.slice(MEDIA_MESSAGE_PREFIX.length);
  const signatureSeparator = signedPayload.lastIndexOf(".");
  if (signatureSeparator < 0) return null;
  const payload = signedPayload.slice(0, signatureSeparator);
  const signature = signedPayload.slice(signatureSeparator + 1);
  if (!/^[\da-f]{64}$/i.test(signature)) return null;

  const expectedSignature = createHmac("sha256", getSigningKey())
    .update(payload)
    .digest();
  const receivedSignature = Buffer.from(signature, "hex");
  if (!timingSafeEqual(receivedSignature, expectedSignature)) return null;

  try {
    const media = JSON.parse(payload);
    if (
      typeof media.key !== "string" ||
      !media.key.startsWith("chat-media/") ||
      typeof media.name !== "string" ||
      typeof media.contentType !== "string"
    ) {
      throw new Error("Invalid stored media message");
    }
    return { ...media, contentType: normalizeContentType(media.contentType) };
  } catch (error) {
    console.error("Unable to read stored chat media metadata:", error);
    throw new Error("Stored chat media metadata is invalid");
  }
};

const uploadChatMedia = async (file, caption) => {
  const bucket = getBucket();
  const key = `chat-media/${randomUUID()}`;
  const contentType = normalizeContentType(file.mimetype);
  const media = {
    key,
    name: sanitizeFileName(file.originalname),
    contentType,
    size: file.size,
    caption,
  };

  await getS3Client().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: file.buffer,
      ContentLength: file.size,
      ContentType: contentType,
      ContentDisposition: "attachment",
    }),
  );
  return media;
};

const deleteChatMedia = async (key) => {
  await getS3Client().send(
    new DeleteObjectCommand({ Bucket: getBucket(), Key: key }),
  );
};

const serializeMediaContent = async (message) => {
  const media = parseMediaMessage(message);
  if (!media) {
    return { message };
  }

  const inline = INLINE_MEDIA_TYPES.has(media.contentType);
  const fileName = encodeURIComponent(media.name).replace(/['()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  const url = await getSignedUrl(
    getS3Client(),
    new GetObjectCommand({
      Bucket: getBucket(),
      Key: media.key,
      ResponseContentType: media.contentType,
      ResponseContentDisposition: `${inline ? "inline" : "attachment"}; filename*=UTF-8''${fileName}`,
    }),
    { expiresIn: MEDIA_URL_EXPIRATION_SECONDS },
  );

  return {
    message: media.caption || "",
    media: {
      url,
      name: media.name,
      contentType: media.contentType,
      size: media.size,
    },
  };
};

export {
  deleteChatMedia,
  encodeMediaMessage,
  parseMediaMessage,
  serializeMediaContent,
  uploadChatMedia,
};
