import { Context } from "hono";
import { getValidForm, getValidParam } from "../../middlewares/validator.js";
import { accessoryIdParamSchema } from "../../validator/accessory-photo.validator.js";
import { photoIdParamSchema, uploadPhotoSchema } from "../../validator/photo.validator.js";
import { AccessoryPhotoService } from "./accessory-photos.service.js";

export class AccessoryPhotoController {
    constructor(private accessoryPhotoService: AccessoryPhotoService) { }

    async getByAccessoryId(c: Context): Promise<Response> {
        const { accessoryId } = getValidParam(c, accessoryIdParamSchema);
        const photos = await this.accessoryPhotoService.getByAccessoryId(accessoryId);
        return c.json(photos, 200);
    }

    async create(c: Context): Promise<Response> {
        const { accessoryId } = getValidParam(c, accessoryIdParamSchema);
        const { photo } = getValidForm(c, uploadPhotoSchema);
        const newPhoto = await this.accessoryPhotoService.createPhoto(accessoryId, photo);
        return c.json(newPhoto, 201);
    }

    async updatePrimary(c: Context): Promise<Response> {
        const { photoId } = getValidParam(c, photoIdParamSchema);
        const updatedPhoto = await this.accessoryPhotoService.updatePrimaryPhoto(photoId);
        return c.json(updatedPhoto, 200);
    }

    async delete(c: Context): Promise<Response> {
        const { photoId } = getValidParam(c, photoIdParamSchema);
        const deletedPhoto = await this.accessoryPhotoService.deletePhoto(photoId);
        return c.json(deletedPhoto, 200);
    }
}
