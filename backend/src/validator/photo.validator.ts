import { z } from "zod";
import { ALLOWED_PHOTO_TYPES, MAX_PHOTO_SIZE } from "../utils/storage.js";
import { paramId } from "./common.validator.js";

// Shared by figure photos and accessory photos: same id param and same upload rules.

export const photoIdParamSchema = z.object({
    photoId: paramId("Photo ID"),
});

export const uploadPhotoSchema = z.object({
    photo: z
        .file({ error: "Photo file is required" })
        .max(MAX_PHOTO_SIZE, { error: "Photo must be smaller than 10 MB" })
        .mime([...ALLOWED_PHOTO_TYPES], {
            error: "Only JPEG, PNG, and WEBP images are allowed",
        }),
});
