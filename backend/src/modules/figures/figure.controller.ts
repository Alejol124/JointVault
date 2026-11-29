import { Context } from "hono";
import { FigureService } from "./figure.service.js";
import { getValidJson, getValidParam } from "../../middlewares/validator.js";
import { idParamSchema } from "../../validator/common.validator.js";
// import { createCharacterSchema, updateCharacterSchema } from "../../validator/character.validator.js";

export class FigureController {
    constructor(private figureService: FigureService) { }

    async getAllFigures(c: Context): Promise<Response> {
        const figures = await this.figureService.getAllFigures();
        return c.json(figures, 200);
    }


}