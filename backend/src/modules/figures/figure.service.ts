import type { Figure, FigureSummary, FigureSummaryRow, IFigureRepository } from "./figure.repository.js";
import type { CreateFigureDTO, UpdateFigureDTO, FigureFilters } from "../../validator/figure.validator.js";
import { AppError } from "../../utils/AppError.js";
import { handleDatabaseError, type DbErrorMessages } from "../../utils/dbErrorHandler.js";
import type { FigurePhotoResponse, IFigurePhotoReader } from "../figure-photos/figure-photos.repository.js";
import { toPhotoResponse } from "../figure-photos/figure-photos.service.js";
import { photoUrl } from "../../utils/storage.js";

// What the figure page needs. The lists stay empty until their modules exist.
export type FigureDetail = FigureSummary & {
    photos: FigurePhotoResponse[];
    accessories: unknown[]; // TODO (figure_accessories module)
    expenses: unknown[];    // TODO (finances module)
    savings: unknown[];     // TODO (finances module)
};

// Errors that INSERT / UPDATE on figures can raise, translated by constraint name
const WRITE_ERRORS: DbErrorMessages = {
    constraints: {
        figures_franchise_id_fkey: "The franchise does not exist.",
        // Composite FKs can't tell "does not exist" from "belongs to another franchise"
        figures_character_id_franchise_id_fkey: "The character does not exist or does not belong to the figure's franchise.",
        figures_arc_id_franchise_id_fkey: "The arc does not exist or does not belong to the figure's franchise.",
        figures_product_lines_id_fkey: "The product line does not exist.",
        chk_consistency_release: "Release year is required when release month is set.",
    },
    // Trigger tg_protect_arc_usage
    triggerException: "This franchise does not use arcs, so the figure cannot have an arc.",
};

// Errors that DELETE can raise: tables that still point to the figure (ON DELETE RESTRICT)
const DELETE_ERRORS: DbErrorMessages = {
    constraints: {
        figure_photos_figure_id_fkey: "Cannot delete this figure because it still has photos. Delete them first or archive the figure.",
        figure_accessories_figure_id_fkey: "Cannot delete this figure because it still has accessories. Delete them first or archive the figure.",
    },
    foreignKeyViolation: "Cannot delete this figure because other records still reference it. Archive it instead.",
};

/** SQL row → read model: the primary photo's storage_key becomes a URL. */
function toSummary(row: FigureSummaryRow): FigureSummary {
    const { primary_photo_key, ...rest } = row;
    return { ...rest, primary_photo_url: primary_photo_key ? photoUrl(primary_photo_key) : null };
}

export class FigureService {

    constructor(
        private figureRepository: IFigureRepository,
        private photoReader: IFigurePhotoReader
    ) { }

    async getAll(filters: FigureFilters): Promise<FigureSummary[]> {
        const rows = await this.figureRepository.getAll(filters);
        return rows.map(toSummary);
    }

    async getById(id: number): Promise<FigureDetail> {
        const figure = await this.figureRepository.getById(id);
        if (!figure) {
            throw new AppError(`Figure with ID ${id} does not exist`, 404);
        }
        const photos = await this.photoReader.getByFigureId(id);
        // accessories / expenses / savings stay empty until those modules exist
        return { ...toSummary(figure), photos: photos.map(toPhotoResponse), accessories: [], expenses: [], savings: [] };
    }

    async create(dto: CreateFigureDTO): Promise<FigureSummary> {
        let created: Figure | null;
        try {
            created = await this.figureRepository.create(dto);
        } catch (error: any) {
            handleDatabaseError(error, WRITE_ERRORS);
        }
        if (!created) throw new AppError("Could not create the figure", 500);

        // Return the same shape as GET /:id summary (with names), not the bare row
        return this.getSummaryOrFail(created.id);
    }

    async update(id: number, dto: UpdateFigureDTO): Promise<FigureSummary> {
        let updated: Figure | null;
        try {
            updated = await this.figureRepository.update(id, dto);
        } catch (error: any) {
            handleDatabaseError(error, WRITE_ERRORS);
        }
        if (!updated) throw new AppError(`Figure with ID ${id} does not exist`, 404);

        return this.getSummaryOrFail(id);
    }

    async setArchived(id: number, isArchived: boolean): Promise<FigureSummary> {
        const updated = await this.figureRepository.setArchived(id, isArchived);
        if (!updated) throw new AppError(`Figure with ID ${id} does not exist`, 404);

        return this.getSummaryOrFail(id);
    }

    async delete(id: number): Promise<Figure> {
        let deleted: Figure | null;
        try {
            deleted = await this.figureRepository.delete(id);
        } catch (error: any) {
            handleDatabaseError(error, DELETE_ERRORS);
        }
        if (!deleted) throw new AppError(`Figure with ID ${id} does not exist`, 404);
        return deleted;
    }

    private async getSummaryOrFail(id: number): Promise<FigureSummary> {
        const figure = await this.figureRepository.getById(id);
        if (!figure) throw new AppError(`Figure with ID ${id} does not exist`, 404);
        return toSummary(figure);
    }
}
