import { google } from "googleapis";
import { Readable } from "stream";

/**
 * Initializes Google Drive client using OAuth2 Refresh Token (Personal 15GB Drive Support)
 * Ensures all files are stored purely on Google Drive to keep database & hosting costs at ZERO.
 */
function getDriveClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    console.error("[GDrive] Missing OAuth2 credentials in .env");
    return null;
  }

  const oauth2Client = new google.auth.OAuth2(
    clientId,
    clientSecret,
    "https://developers.google.com/oauthplayground"
  );

  oauth2Client.setCredentials({ refresh_token: refreshToken });
  return google.drive({ version: "v3", auth: oauth2Client });
}

export async function uploadFileToDrive(
  buffer: Buffer,
  fileName: string,
  mimeType: string
): Promise<string> {
  const drive = getDriveClient();
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;

  if (!drive) {
    throw new Error("Google Drive credentials not configured in .env (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN).");
  }

  const sanitizedName = `${Date.now()}_${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;

  const fileMetadata: { name: string; parents?: string[] } = {
    name: sanitizedName,
  };

  if (folderId) {
    fileMetadata.parents = [folderId];
  }

  const media = {
    mimeType: mimeType || "application/octet-stream",
    body: Readable.from(buffer),
  };

  try {
    const response = await drive.files.create({
      requestBody: fileMetadata,
      media: media,
      fields: "id, name, webViewLink, webContentLink",
    });

    const fileId = response.data.id;
    if (!fileId) throw new Error("Failed to retrieve file ID from Google Drive.");

    try {
      await drive.permissions.create({
        fileId: fileId,
        requestBody: { role: "reader", type: "anyone" },
      });
    } catch (permErr) {
      console.warn("[GDrive] Warning: Could not set public permissions", permErr);
    }

    return response.data.webViewLink || `https://drive.google.com/file/d/${fileId}/view?usp=sharing`;
  } catch (error: unknown) {
    const errObj = error as { response?: { data?: { error_description?: string } }; message?: string };
    const errMessage = errObj?.response?.data?.error_description || errObj?.message || "Google Drive upload failed";
    console.error("[GDrive Error]", errMessage);
    if (String(errMessage).includes("invalid_grant") || String(errMessage).includes("expired or revoked")) {
      throw new Error("Google Drive authorization expired (invalid_grant). The GOOGLE_REFRESH_TOKEN in .env has expired and needs to be renewed.");
    }
    throw new Error(errMessage);
  }
}

export interface DriveQuotaTelemetry {
  status: "ONLINE" | "UNCONFIGURED" | "ERROR";
  usageBytes: number;
  limitBytes: number;
  usageInDriveBytes: number;
  errorMessage?: string;
}

let cachedDriveQuota: DriveQuotaTelemetry | null = null;
let cachedDriveQuotaAt = 0;

/**
 * Fetches live Google Drive storage quota metrics with a 60s server TTL cache.
 */
export async function getDriveStorageUsage(): Promise<DriveQuotaTelemetry> {
  const now = Date.now();
  if (cachedDriveQuota && now - cachedDriveQuotaAt < 60_000) {
    return cachedDriveQuota;
  }

  const drive = getDriveClient();
  if (!drive) {
    return {
      status: "UNCONFIGURED",
      usageBytes: 0,
      limitBytes: 0,
      usageInDriveBytes: 0,
      errorMessage: "OAuth2 credentials missing",
    };
  }

  try {
    const res = await drive.about.get({ fields: "storageQuota" });
    const quota = res.data.storageQuota;
    const telemetry: DriveQuotaTelemetry = {
      status: "ONLINE",
      usageBytes: Number(quota?.usage || 0),
      limitBytes: Number(quota?.limit || 0),
      usageInDriveBytes: Number(quota?.usageInDrive || 0),
    };
    cachedDriveQuota = telemetry;
    cachedDriveQuotaAt = now;
    return telemetry;
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to inspect Drive quota";
    return {
      status: "ERROR",
      usageBytes: 0,
      limitBytes: 0,
      usageInDriveBytes: 0,
      errorMessage: msg.slice(0, 120),
    };
  }
}
