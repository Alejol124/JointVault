import { AppError } from "../../utils/AppError.js";
import { discardPhotoFile, photoUrl, storeUploadedPhoto } from "../../utils/storage.js";
import { handleDatabaseError, type DbErrorMessages } from "../../utils/dbErrorHandler.js";
import type { IAccessoryChecker } from "../accessories/accessory.repository.js";
import type { AccessoryPhoto, AccessoryPhotoResponse, IAccessoryPhotoRepository } from "./accessory-photos.repository.js";

// Both happen only in the gap between our exists() check and the INSERT (a race), but they can.
// Keys are the exact constraint/index names in PostgreSQL (pg puts them in error.constraint).
const UPLOAD_ERRORS: DbErrorMessages = {
    constraints: {
        accessories_photos_figure_accessory_id_fkey: "The accessory does not exist.",
        idx_accessory_primary_photo: "Another upload happened at the same time. Try again.",
    },
};

// Two requests picking DIFFERENT photos of the same accessory at once: each locks its own
// photo, both reach the second UPDATE, and the index rejects the second primary.
const SET_PRIMARY_ERRORS: DbErrorMessages = {
    constraints: {
        idx_accessory_primary_photo: "The cover photo was changed at the same time. Try again.",
    },
};

const DELETE_ERRORS: DbErrorMessages = {
    constraints: {
        idx_accessory_primary_photo: "The photos of this accessory changed at the same time. Try again.",
    },
};

/** Row → what the client receives: the URL is built from storage_key in one place (photoUrl). */
export function toAccessoryPhotoResponse(photo: AccessoryPhoto): AccessoryPhotoResponse {
    return { ...photo, url: photoUrl(photo.storage_key) };
}

export class AccessoryPhotoService {

    constructor(
        private accessoryPhotoRepository: IAccessoryPhotoRepository,
        private accessoryChecker: IAccessoryChecker,
    ) { }

    // Here the id is in the PATH (/accessories/:accessoryId/photos): it names one resource, so 404
    async getByAccessoryId(accessoryId: number): Promise<AccessoryPhotoResponse[]> {
        if (!(await this.accessoryChecker.exists(accessoryId))) {
            throw new AppError(`Accessory with ID ${accessoryId} does not exist`, 404);
        }
        const photos = await this.accessoryPhotoRepository.getByAccessoryId(accessoryId);
        return photos.map(toAccessoryPhotoResponse);
    }

    async createPhoto(accessoryId: number, file: File): Promise<AccessoryPhotoResponse> {
        // Checked BEFORE writing the file, so a wrong id never touches the disk
        if (!(await this.accessoryChecker.exists(accessoryId))) {
            throw new AppError(`Accessory with ID ${accessoryId} does not exist`, 404);
        }

        // Checks the real image type and writes the file; returns its storage_key
        const storageKey = await storeUploadedPhoto(`accessories/${accessoryId}`, file);

        try {
            const newPhoto = await this.accessoryPhotoRepository.create(accessoryId, storageKey);
            if (!newPhoto) {
                throw new AppError("Failed to create accessory photo", 500);
            }
            return toAccessoryPhotoResponse(newPhoto);
        } catch (error: unknown) {
            // The row didn't make it, so the file on disk would be an orphan
            await discardPhotoFile(storageKey);
            handleDatabaseError(error, UPLOAD_ERRORS);
        }
    }

    async updatePrimaryPhoto(photoId: number): Promise<AccessoryPhotoResponse> {
        let updated: AccessoryPhoto | null;
        try {
            updated = await this.accessoryPhotoRepository.updatePrimaryPhoto(photoId);
        } catch (error) {
            handleDatabaseError(error, SET_PRIMARY_ERRORS);
        }
        if (!updated) throw new AppError(`Photo with ID ${photoId} does not exist`, 404);
        return toAccessoryPhotoResponse(updated);
    }

    async deletePhoto(photoId: number): Promise<AccessoryPhotoResponse> {
        let deleted: AccessoryPhoto | null;
        try {
            deleted = await this.accessoryPhotoRepository.deletePhoto(photoId);
        } catch (error) {
            handleDatabaseError(error, DELETE_ERRORS);
        }
        if (!deleted) throw new AppError(`Photo with ID ${photoId} does not exist`, 404);

        // Only after COMMIT: if the transaction had failed, the file must still be there
        await discardPhotoFile(deleted.storage_key);
        return toAccessoryPhotoResponse(deleted);
    }
}
