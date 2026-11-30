import { AppError } from "../../utils/AppError.js";
import { photoUrl } from "../../utils/storage.js";
import type { IFigureChecker } from "../figures/figure.repository.js";
import type { FigurePhoto, FigurePhotoResponse, IFigurePhotoRepository } from "./figure-photos.repository.js";

/** Row → what the client receives. Used here and by the figures module, so the URL is built in one place. */
export function toPhotoResponse(photo: FigurePhoto): FigurePhotoResponse {
    return { ...photo, url: photoUrl(photo.storage_key) };
}

export class FigurePhotoService {

    constructor(
        private figurePhotoRepository: IFigurePhotoRepository,
        private figureChecker: IFigureChecker,
    ) { }

    async getByFigureId(figureId: number): Promise<FigurePhotoResponse[]> {
        // "The figure doesn't exist" (404) is not the same as "it has no photos" (200 with [])
        if (!(await this.figureChecker.exists(figureId))) {
            throw new AppError(`Figure with ID ${figureId} does not exist`, 404);
        }

        const photos = await this.figurePhotoRepository.getByFigureId(figureId);
        return photos.map(toPhotoResponse);
    }
}
