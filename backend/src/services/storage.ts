import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const S3_ENDPOINT = process.env.S3_ENDPOINT;
const S3_REGION = process.env.S3_REGION || "us-east-1";
const S3_BUCKET = process.env.S3_BUCKET_NAME || "jersey-fit-assets";
const S3_PUBLIC_BASE = process.env.S3_PUBLIC_BASE_URL;

export const s3Client = new S3Client({
  endpoint: S3_ENDPOINT,
  region: S3_REGION,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID || "mock-access-key",
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "mock-secret-key",
  },
  forcePathStyle: true,
});

export class StorageService {
  /**
   * Validate MIME type and size. Images <= 2MB, CSV <= 5MB
   */
  static validateUpload(type: "product_image" | "logo" | "roster" | "agent_qr", mimeType: string, sizeBytes?: number) {
  if (type === "product_image" || type === "logo" || type === "agent_qr") {
      if (!mimeType.startsWith("image/")) {
        throw new Error("Invalid file type: Must be an image");
      }
      if (sizeBytes && sizeBytes > 2 * 1024 * 1024) {
        throw new Error("File exceeds 2 MB limit");
      }
       } else if (type === "roster") {
      const validRoster = [
        "text/csv",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/pdf",
        "text/plain",
        "application/octet-stream",
      ];
      if (!validRoster.includes(mimeType)) {
        throw new Error("Invalid file type: Must be a CSV, Excel, or PDF roster file");
      }
      if (sizeBytes && sizeBytes > 5 * 1024 * 1024) {
        throw new Error("Roster file exceeds 5 MB limit");
      }
    }
  }

  /**
   * Generates a signed PUT URL for direct client upload
   */
  static async getPresignedUploadUrl(params: {
   type?: "product_image" | "logo" | "roster" | "agent_qr";
    fileName?: string;
    filename?: string;
    mimeType?: string;
    contentType?: string;
    sizeBytes?: number;
    folder?: string;
    isPublic?: boolean;
  }) {
    const rawName = params.fileName || params.filename || "file.jpg";
    const mime = params.mimeType || params.contentType || "image/jpeg";
    const type: "product_image" | "logo" | "roster" | "agent_qr" = params.type || (params.folder === "products" ? "product_image" : "product_image");

    this.validateUpload(type, mime, params.sizeBytes);

    const ext = rawName.split(".").pop() || "jpg";
    const key = `${type}s/${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${ext}`;

    const command = new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: key,
      ContentType: mime,
    });

    const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 900 }); // 15 mins

    // Product images are public, customer logo and roster are private
    const fileUrl =
      (type === "product_image" || params.isPublic) && S3_PUBLIC_BASE
        ? `${S3_PUBLIC_BASE}/${key}`
        : S3_ENDPOINT && S3_BUCKET
          ? `${S3_ENDPOINT}/${S3_BUCKET}/${key}`
          : key;

    return {
      uploadUrl,
      key,
      fileUrl,
    };
  }

  /**
   * Generates a signed GET URL for private files (logos, rosters)
   */
  static async getPresignedDownloadUrl(key: string, expiresInSeconds = 900) {
    const command = new GetObjectCommand({
      Bucket: S3_BUCKET,
      Key: key,
    });

    return await getSignedUrl(s3Client, command, { expiresIn: expiresInSeconds });
  }
    /**
   * Upload a compressed base64 image directly from backend to Object Storage (avoids S3 CORS)
   */
    static async uploadBase64Image(params: {
    dataUrl: string;
    fileName?: string;
   type?: "product_image" | "logo" | "roster" | "agent_qr";
  }) {
    const match = /^data:([^;]+);base64,(.+)$/.exec(params.dataUrl || "");
    if (!match) {
      throw new Error("Invalid file data URL");
    }
    const mime = match[1]!;
    const buffer = Buffer.from(match[2]!, "base64");
    const type = params.type || "product_image";

    this.validateUpload(type, mime, buffer.byteLength);

    const extFromName = params.fileName?.split(".").pop()?.toLowerCase();
    const extFromMime = mime.split("/")[1]?.replace("jpeg", "jpg") || "bin";
    const ext = type === "roster" && extFromName ? extFromName : extFromMime;
    const key = `${type}s/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${ext}`;

    await s3Client.send(
      new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: key,
        Body: buffer,
        ContentType: mime,
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );

    const base = S3_PUBLIC_BASE ? S3_PUBLIC_BASE.replace(/\/$/, "") : "/api/media";
    return {
      key,
      fileUrl: `${base}/${key}`,
    };
  }

  /**
   * Read an object from S3 for /api/media/<key>
   */
  static async getObject(key: string) {
    const command = new GetObjectCommand({
      Bucket: S3_BUCKET,
      Key: key,
    });
    return await s3Client.send(command);
  }
}
