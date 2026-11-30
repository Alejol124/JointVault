import { Context } from "hono";
import { FigureService } from "./figure.service.js";
import { getValidJson, getValidParam, getValidQuery } from "../../middlewares/validator.js";
import { idParamSchema } from "../../validator/common.validator.js";
import {
    archiveFigureSchema,
    createFigureSchema,
    listFiguresQuerySchema,
    updateFigureSchema,
} from "../../validator/figure.validator.js";

export class FigureController {
    constructor(private figureService: FigureService) { }

    async getAll(c: Context): Promise<Response> {
        const filters = getValidQuery(c, listFiguresQuerySchema);
        const figures = await this.figureService.getAll(filters);
        return c.json(figures, 200);
    }

    async getById(c: Context): Promise<Response> {
        const { id } = getValidParam(c, idParamSchema);
        const figure = await this.figureService.getById(id);
        return c.json(figure, 200);
    }

    async create(c: Context): Promise<Response> {
        const figureData = getValidJson(c, createFigureSchema);
        const newFigure = await this.figureService.create(figureData);
        return c.json(newFigure, 201);
    }

    async update(c: Context): Promise<Response> {
        const { id } = getValidParam(c, idParamSchema);
        const figureData = getValidJson(c, updateFigureSchema);
        const updatedFigure = await this.figureService.update(id, figureData);
        return c.json(updatedFigure, 200);
    }

    async setArchived(c: Context): Promise<Response> {
        const { id } = getValidParam(c, idParamSchema);
        const { is_archived } = getValidJson(c, archiveFigureSchema);
        const figure = await this.figureService.setArchived(id, is_archived);
        return c.json(figure, 200);
    }

    async delete(c: Context): Promise<Response> {
        const { id } = getValidParam(c, idParamSchema);
        const deleted = await this.figureService.delete(id);
        return c.json(deleted, 200);
    }

}
