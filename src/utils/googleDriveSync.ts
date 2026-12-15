// Google Drive sync engine handling appDataFolder

import type { AppStateData } from "./appDataSync";

const DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files";
const DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files";
const BACKUP_FILENAME = "sessionsmith_backup.json";
// Backups written before the rename to SessionSmith.
const LEGACY_BACKUP_FILENAME = "notesmith_backup.json";

const LAST_SYNCED_KEY = "sessionsmith_drive_last_synced";

interface DriveFile {
    id: string;
    name: string;
    modifiedTime?: string;
}

/** Thrown when Drive rejects the access token (expired or revoked). */
export class DriveAuthError extends Error {
    constructor(message = "Your Google session has expired. Please sign in again.") {
        super(message);
        this.name = "DriveAuthError";
    }
}

/** Thrown when the Drive backup changed since this device last synced. */
export class DriveConflictError extends Error {
    constructor() {
        super("Google Drive has newer data from another device or session. Pull from Drive first, or push manually from Settings to overwrite it.");
        this.name = "DriveConflictError";
    }
}

function escapeDriveQueryValue(value: string): string {
    return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function assertOk(res: Response, action: string): Promise<void> {
    if (res.ok) return;
    if (res.status === 401) throw new DriveAuthError();

    // Surface Google's own reason (e.g. API not enabled, scope not granted).
    let reason = "";
    let message = "";
    try {
        const body = await res.json();
        reason = body?.error?.errors?.[0]?.reason ?? "";
        message = body?.error?.message ?? "";
    } catch {
        // Body wasn't JSON; fall through to the generic message.
    }

    if (res.status === 403) {
        if (reason === "insufficientPermissions" || reason === "ACCESS_TOKEN_SCOPE_INSUFFICIENT") {
            throw new DriveAuthError("Google Drive access was not granted. Sign in again and allow access to the app's Drive storage.");
        }
        if (reason === "accessNotConfigured") {
            throw new Error("The Google Drive API is not enabled for this app's Google Cloud project.");
        }
    }
    throw new Error(`Failed to ${action} (HTTP ${res.status}${message ? `: ${message}` : ""})`);
}

function getLastSynced(): number {
    return parseInt(localStorage.getItem(LAST_SYNCED_KEY) || "0", 10) || 0;
}

function setLastSynced(modifiedTime: string | undefined): void {
    const ms = modifiedTime ? Date.parse(modifiedTime) : NaN;
    if (!Number.isNaN(ms)) localStorage.setItem(LAST_SYNCED_KEY, String(ms));
}

/** Forget what this device last synced (e.g. on sign out). */
export function clearSyncState(): void {
    localStorage.removeItem(LAST_SYNCED_KEY);
}

async function findBackupFile(token: string, name: string): Promise<DriveFile | null> {
    const query = new URLSearchParams({
        spaces: "appDataFolder",
        q: `name='${escapeDriveQueryValue(name)}'`,
        fields: "files(id, name, modifiedTime)",
    });

    const res = await fetch(`${DRIVE_FILES_URL}?${query.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    await assertOk(res, "query Google Drive");

    const data = await res.json();
    const files = (data.files ?? []) as DriveFile[];
    return files.length > 0 ? files[0] : null;
}

/** Finds the current backup, falling back to one written under the legacy name. */
async function getBackupFile(token: string): Promise<DriveFile | null> {
    return (await findBackupFile(token, BACKUP_FILENAME)) ?? (await findBackupFile(token, LEGACY_BACKUP_FILENAME));
}

/**
 * Pushes the full app settings onto Google Drive.
 * Unless `force` is set, refuses to overwrite a backup that changed since this
 * device last synced, so a stale or fresh device can't clobber newer data.
 * @param token OAuth Access Token
 * @param appData The complete JSON object representing app state to backup
 */
export async function pushToDrive(token: string, appData: AppStateData, force = false): Promise<void> {
    const existing = await getBackupFile(token);

    if (existing && !force) {
        const remoteModified = existing.modifiedTime ? Date.parse(existing.modifiedTime) : 0;
        if (remoteModified > getLastSynced()) throw new DriveConflictError();
    }

    const metadata = { name: BACKUP_FILENAME, parents: ["appDataFolder"] };

    const form = new FormData();
    form.append("metadata", new Blob([JSON.stringify(existing ? { name: BACKUP_FILENAME } : metadata)], { type: "application/json" }));
    form.append("file", new Blob([JSON.stringify(appData, null, 2)], { type: "application/json" }));

    const url = existing
        ? `${DRIVE_UPLOAD_URL}/${existing.id}?uploadType=multipart&fields=id,modifiedTime`
        : `${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id,modifiedTime`;

    const res = await fetch(url, {
        method: existing ? "PATCH" : "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
    });
    await assertOk(res, "upload to Google Drive");

    const saved = (await res.json()) as DriveFile;
    setLastSynced(saved.modifiedTime);
}

/**
 * Pulls the backup file from Google Drive if it exists
 * @param token OAuth Access Token
 * @returns The parsed JSON object of the backup, or null if no backup exists
 */
export async function pullFromDrive(token: string): Promise<AppStateData | null> {
    const file = await getBackupFile(token);
    if (!file) return null;

    const res = await fetch(`${DRIVE_FILES_URL}/${file.id}?alt=media`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    await assertOk(res, "download file from Google Drive");

    const text = await res.text();
    let parsed: AppStateData;
    try {
        parsed = JSON.parse(text);
    } catch {
        throw new Error("Backup file in Google Drive is corrupted or invalid");
    }

    setLastSynced(file.modifiedTime);
    return parsed;
}
