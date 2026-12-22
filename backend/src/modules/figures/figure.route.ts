import { Hono } from "hono";
import { FigureRepository } from "./figure.repository.js";
import { FigureService } from "./figure.service.js";
import { FigureController } from "./figure.controller.js";
import { validateJson, validateParams, validateQuery } from "../../middlewares/validator.js"
import { idParamSchema } from "../../validator/common.validator.js"
import {
    archiveFigureSchema,
    createFigureSchema,
    listFiguresQuerySchema,
    updateFigureSchema,
} from "../../validator/figure.validator.js";
import { FigurePhotoRepository } from "../figure-photos/figure-photos.repository.js"
import { AccessoryRepository } from "../accessories/accessory.repository.js";

const figureRouter = new Hono();

const figureRepository = new FigureRepository();
const figurePhotosRepository = new FigurePhotoRepository(); // used only as IFigurePhotoReader
const accessoryRepository = new AccessoryRepository();      // used only as IAccessoryReader
const figureService = new FigureService(figureRepository, figurePhotosRepository, accessoryRepository);


const figureController = new FigureController(figureService);

figureRouter.get("/", validateQuery(listFiguresQuerySchema), (c) => figureController.getAll(c));
figureRouter.get("/:id", validateParams(idParamSchema), (c) => figureController.getById(c));
figureRouter.post("/", validateJson(createFigureSchema), (c) => figureController.create(c));
figureRouter.patch("/:id/archive", validateParams(idParamSchema), validateJson(archiveFigureSchema), (c) => figureController.setArchived(c));
figureRouter.patch("/:id", validateParams(idParamSchema), validateJson(updateFigureSchema), (c) => figureController.update(c));
figureRouter.delete("/:id", validateParams(idParamSchema), (c) => figureController.delete(c));


export default figureRouter;
