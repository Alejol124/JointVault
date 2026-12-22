import { z } from "zod";
import { paramId } from "./common.validator.js";

// A name that says WHICH id it is: :figureId and :photoId never get mixed up this way.
// photoIdParamSchema and uploadPhotoSchema live in photo.validator.ts (shared with accessory photos).
export const figureIdParamSchema = z.object({
    figureId: paramId("Figure ID"),
});
