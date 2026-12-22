import { Hono } from "hono";
import { validateForm, validateParams } from "../../middlewares/validator.js";
import { photoBodyLimit } from "../../middlewares/photoBodyLimit.js";
import { accessoryIdParamSchema } from "../../validator/accessory-photo.validator.js";
import { photoIdParamSchema, uploadPhotoSchema } from "../../validator/photo.validator.js";
import { AccessoryRepository } from "../accessories/accessory.repository.js";
import { AccessoryPhotoController } from "./accessory-photos.controller.js";
import { AccessoryPhotoRepository } from "./accessory-photos.repository.js";
import { AccessoryPhotoService } from "./accessory-photos.service.js";

// Mounted at /api, like figure photos: the paths below name both resources
const accessoryPhotoRouter = new Hono();

const accessoryPhotoRepository = new AccessoryPhotoRepository();
const accessoryRepository = new AccessoryRepository(); // used only as IAccessoryChecker
const accessoryPhotoService = new AccessoryPhotoService(accessoryPhotoRepository, accessoryRepository);
const accessoryPhotoController = new AccessoryPhotoController(accessoryPhotoService);

accessoryPhotoRouter.get(
    "/accessories/:accessoryId/photos",
    validateParams(accessoryIdParamSchema),
    (c) => accessoryPhotoController.getByAccessoryId(c)
);
accessoryPhotoRouter.post(
    "/accessories/:accessoryId/photos",
    photoBodyLimit,
    validateParams(accessoryIdParamSchema),
    validateForm(uploadPhotoSchema),
    (c) => accessoryPhotoController.create(c)
);
accessoryPhotoRouter.patch("/accessory-photos/:photoId/primary", validateParams(photoIdParamSchema), (c) => accessoryPhotoController.updatePrimary(c));
accessoryPhotoRouter.delete("/accessory-photos/:photoId", validateParams(photoIdParamSchema), (c) => accessoryPhotoController.delete(c));

export default accessoryPhotoRouter;
