import { Hono } from "hono";
import { validateForm, validateParams } from "../../middlewares/validator.js";
import { figureIdParamSchema, photoIdParamSchema, uploadPhotoSchema } from "../../validator/figure-photo.validator.js";
import { FigureRepository } from "../figures/figure.repository.js";
import { FigurePhotoController } from "./figure-photos.controller.js";
import { FigurePhotoRepository } from "./figure-photos.repository.js";
import { FigurePhotoService } from "./figure-photos.service.js";
import { bodyLimit } from "hono/body-limit";
import { MAX_PHOTO_SIZE } from "../../utils/storage.js";

const figurePhotoRouter = new Hono();

const figurePhotoRepository = new FigurePhotoRepository();
const figureRepository = new FigureRepository(); // used only as IFigureChecker
const figurePhotoService = new FigurePhotoService(figurePhotoRepository, figureRepository);
const figurePhotoController = new FigurePhotoController(figurePhotoService);

figurePhotoRouter.get("/figures/:figureId/photos", validateParams(figureIdParamSchema), (c) => figurePhotoController.getByFigureId(c));
figurePhotoRouter.post(
    "/figures/:figureId/photos",
    bodyLimit({
        maxSize: MAX_PHOTO_SIZE,
        onError: (c) => {
            return c.json(
                { ok: false, error: "File size exceeds the 10 MB limit" },
                413
            );
        },
    }),
    validateParams(figureIdParamSchema),
    validateForm(uploadPhotoSchema),
    (c) => figurePhotoController.createPhotoForFigure(c)
);
figurePhotoRouter.patch("/figure-photos/:photoId/primary", validateParams(photoIdParamSchema), (c) => figurePhotoController.updatePrimaryPhoto(c));
figurePhotoRouter.delete("/figure-photos/:photoId", validateParams(photoIdParamSchema), (c) => figurePhotoController.deletePhoto(c));

export default figurePhotoRouter;
