import { AppError } from "../../utils/AppError.js";
import crypto from "node:crypto";
import { detectImageType, savePhoto, deletePhoto, photoUrl } from "../../utils/storage.js";
import type { IFigureChecker } from "../figures/figure.repository.js";
import type { FigurePhoto, FigurePhotoResponse, IFigurePhotoRepository } from "./figure-photos.repository.js";
import { handleDatabaseError, type DbErrorMessages } from "../../utils/dbErrorHandler.js";

// Both happen only in the gap between our checks and the INSERT (a race), but they can happen.
// Keys are the exact constraint/index names in PostgreSQL (pg puts them in error.constraint).
const UPLOAD_ERRORS: DbErrorMessages = {
    constraints: {
        figure_photos_figure_id_fkey: "The figure does not exist.",
        idx_figure_primary_photo: "Another upload happened at the same time. Try again.",
    },
};

// Two requests picking DIFFERENT photos of the same figure at once: each locks its own
// photo, both reach the second UPDATE, and the index rejects the second primary.
const SET_PRIMARY_ERRORS: DbErrorMessages = {
    constraints: {
        idx_figure_primary_photo: "The catalog photo was changed at the same time. Try again.",
    },
};

const DELETE_ERRORS: DbErrorMessages = {
    constraints: {
        idx_figure_primary_photo: "The photos of this figure changed at the same time. Try again.",
    },
};

/** Row → what the client receives. Used here and by the figures module, so the URL is built in one place. */
export function toPhotoResponse(photo: FigurePhoto): FigurePhotoResponse {
    return { ...photo, url: photoUrl(photo.storage_key) };
}

export class FigurePhotoService {

    constructor(
        private figurePhotoRepository: IFigurePhotoRepository,
        private figureChecker: IFigureChecker,
    ) { }

    async getByFigureId(figureId: number): Promise<FigurePhotoResponse[]> {

        if (!(await this.figureChecker.exists(figureId))) {
            throw new AppError(`Figure with ID ${figureId} does not exist`, 404);
        }

        const photos = await this.figurePhotoRepository.getByFigureId(figureId);
        return photos.map(toPhotoResponse);
    }

    async createPhoto(figureId: number, file: File): Promise<FigurePhotoResponse> {

        if (!(await this.figureChecker.exists(figureId))) {
            throw new AppError(`Figure with ID ${figureId} does not exist`, 404);
        }

        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const ext = detectImageType(buffer);

        if (!ext) {
            throw new AppError("Invalid image format. Allowed: jpg, png, webp", 400);
        }

        const storageKey = `figures/${figureId}/${crypto.randomUUID()}.${ext}`;
        await savePhoto(storageKey, buffer);

        try {

            const newPhoto = await this.figurePhotoRepository.create(figureId, storageKey);
            if (!newPhoto) {
                throw new AppError("Failed to create figure photo", 500);
            }

            return toPhotoResponse(newPhoto);

        } catch (error: unknown) {

            try {
                await deletePhoto(storageKey);
            } catch (cleanupError) {
                console.error(`Could not delete orphan photo file "${storageKey}":`, cleanupError);
            }
            handleDatabaseError(error, UPLOAD_ERRORS);
        }
    }

    async updatePrimaryPhoto(photoId: number): Promise<FigurePhotoResponse> {
        try {
            const updatedPhoto = await this.figurePhotoRepository.updatePrimaryPhoto(photoId);
            if (!updatedPhoto) {
                throw new AppError(`Photo with ID ${photoId} does not exist`, 404);
            }
            return toPhotoResponse(updatedPhoto);
        } catch (error) {
            handleDatabaseError(error, SET_PRIMARY_ERRORS);
        }
    }

    async deletePhotoFigure(photoId: number): Promise<FigurePhotoResponse> {
        let deletedPhoto: FigurePhoto | null;
        try {
            deletedPhoto = await this.figurePhotoRepository.deletePhoto(photoId);
            if (!deletedPhoto) {
                throw new AppError(`Photo with ID ${photoId} does not exist`, 404);
            }
        } catch (error) {
            handleDatabaseError(error, DELETE_ERRORS);
        }

        try {
            await deletePhoto(deletedPhoto.storage_key);
        } catch (error) {
            console.error(`Could not delete photo file "${deletedPhoto.storage_key}":`, error);
        }
        return toPhotoResponse(deletedPhoto);
    }

}
