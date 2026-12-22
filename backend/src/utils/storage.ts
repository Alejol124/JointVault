import { appConfig } from "../config/env.js";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import crypto from "node:crypto";
import path from "node:path";
import { AppError } from "./AppError.js";
/**
 * Two different things, kept apart on purpose:
 *  - UPLOADS_DIR:   where the files live ON DISK (backend/uploads by default).
 *  - UPLOADS_ROUTE: the URL path the browser uses to ask for them.
 * A storage_key like "figures/1/luffy1.webp" is relative to both.
 */
export const UPLOADS_DIR = appConfig.UPLOADS_DIR;
export const UPLOADS_ROUTE = "/uploads";

// 10 MB en bytes (10 * 1024 * 1024)
export const MAX_PHOTO_SIZE = 12 * 1024 * 1024;

export const ALLOWED_PHOTO_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
] as const;

/**
 * The ONLY place that turns a storage_key into a URL.
 * Relative on purpose ("/uploads/figures/1/luffy1.webp"): it works through the
 * Vite proxy in development and on any domain later, without hardcoding localhost.
 * If one day the photos move to the cloud, only this function changes.
 */
export function photoUrl(storageKey: string): string {
    const cleanKey = storageKey.replace(/^\/+/, "");
    return `${UPLOADS_ROUTE}/${cleanKey}`;
}


export function detectImageType(buffer: Buffer): "jpg" | "png" | "webp" | null {
    // Evitar errores si el archivo está vacío o es muy pequeño
    if (buffer.length < 12) return null;

    // 1. JPEG: empieza con FF D8 FF
    if (
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
    ) {
        return "jpg";
    }

    // 2. PNG: empieza con 89 50 4E 47 0D 0A 1A 0A
    if (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
    ) {
        return "png";
    }

    // 3. WEBP: "RIFF" en bytes 0–3 y "WEBP" en bytes 8–11
    if (
        buffer.toString("ascii", 0, 4) === "RIFF" &&
        buffer.toString("ascii", 8, 12) === "WEBP"
    ) {
        return "webp";
    }

    return null;
}

export async function savePhoto(storageKey: string, bytes: Buffer): Promise<void> {
    // 1. Arma la ruta en disco compatible con Windows/Linux/Mac
    const filePath = path.join(UPLOADS_DIR, storageKey);

    // 2. Extrae la carpeta padre (ej. ".../uploads/figures/1") y créala si no existe
    const dir = path.dirname(filePath);
    await mkdir(dir, { recursive: true });

    // 3. Escribe los bytes en el archivo
    await writeFile(filePath, bytes);
}

export async function deletePhoto(storageKey: string): Promise<void> {
    const filePath = path.join(UPLOADS_DIR, storageKey);

    try {
        await unlink(filePath);
    } catch (error) {
        // Si el archivo no existe (ENOENT), ignoramos el error
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
            throw error; // Si es otro error (ej. permisos), sí lo lanzamos
        }
    }
}

/**
 * Shared first half of every photo upload (figure photos, accessory photos):
 * checks the REAL file type by its first bytes (the browser's MIME type can lie),
 * saves it as "<folder>/<random uuid>.<ext>" and returns that storage_key.
 * The caller then INSERTs the row and, if that fails, removes the file with discardPhotoFile.
 */
export async function storeUploadedPhoto(folder: string, file: File): Promise<string> {
    const buffer = Buffer.from(await file.arrayBuffer());
    const ext = detectImageType(buffer);
    if (!ext) {
        throw new AppError("Invalid image format. Allowed: jpg, png, webp", 400);
    }
    const storageKey = `${folder}/${crypto.randomUUID()}.${ext}`;
    await savePhoto(storageKey, buffer);
    return storageKey;
}

/**
 * Removes a photo file when the request must not fail because of it: the DB is already
 * correct (row deleted, or never inserted), and a leftover file only wastes disk space.
 * The error is logged so the orphan file can be found and cleaned by hand.
 */
export async function discardPhotoFile(storageKey: string): Promise<void> {
    try {
        await deletePhoto(storageKey);
    } catch (error) {
        console.error(`Could not delete photo file "${storageKey}":`, error);
    }
}
