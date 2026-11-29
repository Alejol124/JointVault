import { Hono } from "hono";
import { FigureRepository } from "./figures.repository.js";
import { FigureService } from "./figure.service.js";
import { FigureController } from "./figure.controller.js";
import { validateJson, validateParams } from "../../middlewares/validator.js"
import { idParamSchema } from "../../validator/common.validator.js"

// import { createCharacterSchema, updateCharacterSchema } from "../../validator/character.validator.js";

// Create the specific router for franchise-related routes
const figureRouter = new Hono();

const figureRepository = new FigureRepository();
const figureService = new FigureService(figureRepository);
const figureController = new FigureController(figureService);

figureRouter.get("/", (c) => figureController.getAllFigures(c));

export default figureRouter;