import { Context } from "hono";
import { getValidParam } from "../../middlewares/validator.js";
import { figureIdParamSchema } from "../../validator/figure-photo.validator.js";
import { FigurePhotoService } from "./figure-photos.service.js";

export class FigurePhotoController {
    constructor(private figurePhotoService: FigurePhotoService) { }

    async getByFigureId(c: Context): Promise<Response> {
        const { figureId } = getValidParam(c, figureIdParamSchema);
        const photos = await this.figurePhotoService.getByFigureId(figureId);
        return c.json(photos, 200);
    }
}
