import { Hono } from "hono";
import { AccessoryRepository } from "./accessory.repository.js";
import { AccessoryService } from "./accessory.service.js";
import { AccessoryController } from "./accessory.controller.js";
import { validateJson, validateParams, validateQuery } from "../../middlewares/validator.js";
import { idParamSchema } from "../../validator/common.validator.js";
import {
    createAccessorySchema,
    listAccessoriesQuerySchema,
    updateAccessorySchema,
} from "../../validator/accessory.validator.js";

// Mounted at /api/accessories. Here :id is always an ACCESSORY id
// (the accessories of a figure come from ?figure_id=, or inside GET /api/figures/:id).
const accessoryRouter = new Hono();

const accessoryRepository = new AccessoryRepository();
const accessoryService = new AccessoryService(accessoryRepository);
const accessoryController = new AccessoryController(accessoryService);

accessoryRouter.get("/", validateQuery(listAccessoriesQuerySchema), (c) => accessoryController.getAll(c));
accessoryRouter.get("/:id", validateParams(idParamSchema), (c) => accessoryController.getById(c));
accessoryRouter.post("/", validateJson(createAccessorySchema), (c) => accessoryController.create(c));
accessoryRouter.patch("/:id", validateParams(idParamSchema), validateJson(updateAccessorySchema), (c) => accessoryController.update(c));
accessoryRouter.delete("/:id", validateParams(idParamSchema), (c) => accessoryController.delete(c));

export default accessoryRouter;
