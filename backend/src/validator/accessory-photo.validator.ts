import { z } from "zod";
import { paramId } from "./common.validator.js";

// :accessoryId in /api/accessories/:accessoryId/photos.
// photoIdParamSchema and uploadPhotoSchema live in photo.validator.ts (shared with figure photos).
export const accessoryIdParamSchema = z.object({
    accessoryId: paramId("Accessory ID"),
});
