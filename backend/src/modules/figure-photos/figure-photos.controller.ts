import { Context } from "hono";
import { getValidForm, getValidParam } from "../../middlewares/validator.js";
import { figureIdParamSchema } from "../../validator/figure-photo.validator.js";
import { photoIdParamSchema, uploadPhotoSchema } from "../../validator/photo.validator.js";
import { FigurePhotoService } from "./figure-photos.service.js";

export class FigurePhotoController {
    constructor(private figurePhotoService: FigurePhotoService) { }

    async getByFigureId(c: Context): Promise<Response> {
        const { figureId } = getValidParam(c, figureIdParamSchema);
        const photos = await this.figurePhotoService.getByFigureId(figureId);
        return c.json(photos, 200);
    }

    async createPhotoForFigure(c: Context): Promise<Response> {
        const { figureId } = getValidParam(c, figureIdParamSchema);
        const { photo } = getValidForm(c, uploadPhotoSchema);
        const newPhoto = await this.figurePhotoService.createPhoto(figureId, photo);
        return c.json(newPhoto, 201);
    }

    async updatePrimaryPhoto(c: Context): Promise<Response> {
        const { photoId } = getValidParam(c, photoIdParamSchema);
        const updatedPhoto = await this.figurePhotoService.updatePrimaryPhoto(photoId);
        return c.json(updatedPhoto, 200);
    }

    async deletePhoto(c: Context): Promise<Response> {
        const { photoId } = getValidParam(c, photoIdParamSchema);
        const deletedPhoto = await this.figurePhotoService.deletePhotoFigure(photoId);
        return c.json(deletedPhoto, 200);
    }
}
