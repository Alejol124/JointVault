import { Hono } from "hono";
import { validateParams } from "../../middlewares/validator.js";
import { figureIdParamSchema } from "../../validator/figure-photo.validator.js";
import { FigureRepository } from "../figures/figure.repository.js";
import { FigurePhotoController } from "./figure-photos.controller.js";
import { FigurePhotoRepository } from "./figure-photos.repository.js";
import { FigurePhotoService } from "./figure-photos.service.js";

// Mounted at /api in app.ts, because this module answers under two prefixes:
//   /api/figures/:figureId/photos   → the photos OF a figure (figureId = figure)
//   /api/figure-photos/:photoId     → ONE photo (photoId = photo)  [next deliveries]
const figurePhotoRouter = new Hono();

const figurePhotoRepository = new FigurePhotoRepository();
const figureRepository = new FigureRepository(); // used only as IFigureChecker
const figurePhotoService = new FigurePhotoService(figurePhotoRepository, figureRepository);
const figurePhotoController = new FigurePhotoController(figurePhotoService);

figurePhotoRouter.get("/figures/:figureId/photos", validateParams(figureIdParamSchema), (c) => figurePhotoController.getByFigureId(c));

export default figurePhotoRouter;
