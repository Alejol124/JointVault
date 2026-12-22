import { Context } from "hono";
import { AccessoryService } from "./accessory.service.js";
import { getValidJson, getValidParam, getValidQuery } from "../../middlewares/validator.js";
import { idParamSchema } from "../../validator/common.validator.js";
import {
    createAccessorySchema,
    listAccessoriesQuerySchema,
    updateAccessorySchema,
} from "../../validator/accessory.validator.js";

export class AccessoryController {
    constructor(private accessoryService: AccessoryService) { }

    async getAll(c: Context): Promise<Response> {
        const filters = getValidQuery(c, listAccessoriesQuerySchema);
        const accessories = await this.accessoryService.getAll(filters);
        return c.json(accessories, 200);
    }

    async getById(c: Context): Promise<Response> {
        const { id } = getValidParam(c, idParamSchema);
        const accessory = await this.accessoryService.getById(id);
        return c.json(accessory, 200);
    }

    async create(c: Context): Promise<Response> {
        const accessoryData = getValidJson(c, createAccessorySchema);
        const newAccessory = await this.accessoryService.create(accessoryData);
        return c.json(newAccessory, 201);
    }

    async update(c: Context): Promise<Response> {
        const { id } = getValidParam(c, idParamSchema);
        const accessoryData = getValidJson(c, updateAccessorySchema);
        const updatedAccessory = await this.accessoryService.update(id, accessoryData);
        return c.json(updatedAccessory, 200);
    }

    async delete(c: Context): Promise<Response> {
        const { id } = getValidParam(c, idParamSchema);
        const deleted = await this.accessoryService.delete(id);
        return c.json(deleted, 200);
    }
}
