import type {
    Accessory,
    AccessorySummary,
    AccessorySummaryRow,
    IAccessoryRepository,
} from "./accessory.repository.js";
import type { AccessoryFilters, CreateAccessoryDTO, UpdateAccessoryDTO } from "../../validator/accessory.validator.js";
import { AppError } from "../../utils/AppError.js";
import { handleDatabaseError, type DbErrorMessages } from "../../utils/dbErrorHandler.js";
import { discardPhotoFile, photoUrl } from "../../utils/storage.js";

// Errors that INSERT / UPDATE on figure_accessories can raise, translated by constraint name.
// Zod already rejects most of these first; the DB is the last line of defense.
const WRITE_ERRORS: DbErrorMessages = {
    constraints: {
        figure_accessories_figure_id_fkey: "The figure does not exist.",
        figure_accessories_price_check: "Price cannot be negative.",
        figure_accessories_type_check: "Invalid accessory type.",
        figure_accessories_status_check: "Invalid accessory status.",
        chk_store_url_format: "Store link must start with http:// or https://",
    },
};

// The transaction deletes the photos before the accessory, so the RESTRICT FK can only
// fire if a photo slipped in between (the row lock makes that a near-impossible race).
const DELETE_ERRORS: DbErrorMessages = {
    constraints: {
        accessories_photos_figure_accessory_id_fkey: "A photo was added to this accessory at the same time. Try again.",
    },
    foreignKeyViolation: "Cannot delete this accessory because other records still reference it.",
};

/** SQL row → read model: the primary photo's storage_key becomes a URL. Also used by the figures module. */
export function toAccessorySummary(row: AccessorySummaryRow): AccessorySummary {
    const { primary_photo_key, ...rest } = row;
    return { ...rest, primary_photo_url: primary_photo_key ? photoUrl(primary_photo_key) : null };
}

export class AccessoryService {

    constructor(private accessoryRepository: IAccessoryRepository) { }

    /**
     * A figure_id that doesn't exist answers [] (not 404): a query-string filter only narrows
     * the list, like GET /api/figures?franchise_id=99. 404 is for ids in the PATH, which name
     * one concrete resource. Reads also need no handleDatabaseError: a SELECT can't break a constraint.
     */
    async getAll(filters: AccessoryFilters): Promise<AccessorySummary[]> {
        const rows = await this.accessoryRepository.getAll(filters);
        return rows.map(toAccessorySummary);
    }

    async getById(id: number): Promise<AccessorySummary> {
        return this.getSummaryOrFail(id);
    }

    /**
     * No exists() check before the INSERT: the FK figure_accessories_figure_id_fkey rejects a
     * missing figure and WRITE_ERRORS translates it. One query less, and no race between
     * "check" and "insert" (the constraint always has the last word).
     */
    async create(dto: CreateAccessoryDTO): Promise<AccessorySummary> {
        let created: Accessory | null;
        try {
            created = await this.accessoryRepository.create(dto);
        } catch (error) {
            handleDatabaseError(error, WRITE_ERRORS);
        }
        if (!created) throw new AppError("Could not create the accessory", 500);

        // Same shape as GET (with figure_name and photo fields), not the bare row
        return this.getSummaryOrFail(created.id);
    }

    async update(id: number, dto: UpdateAccessoryDTO): Promise<AccessorySummary> {
        let updated: Accessory | null;
        try {
            updated = await this.accessoryRepository.update(id, dto);
        } catch (error) {
            handleDatabaseError(error, WRITE_ERRORS);
        }
        if (!updated) throw new AppError(`Accessory with ID ${id} does not exist`, 404);

        return this.getSummaryOrFail(id);
    }

    /** Deletes the accessory and its photos (rows in one transaction, then the files). */
    async delete(id: number): Promise<Accessory> {
        let deleted;
        try {
            deleted = await this.accessoryRepository.deleteWithPhotos(id);
        } catch (error) {
            handleDatabaseError(error, DELETE_ERRORS);
        }
        if (!deleted) throw new AppError(`Accessory with ID ${id} does not exist`, 404);

        // Only after COMMIT: if the transaction had failed, the files must still be there
        for (const key of deleted.photoKeys) {
            await discardPhotoFile(key);
        }
        return deleted.accessory;
    }

    private async getSummaryOrFail(id: number): Promise<AccessorySummary> {
        const row = await this.accessoryRepository.getById(id);
        if (!row) throw new AppError(`Accessory with ID ${id} does not exist`, 404);
        return toAccessorySummary(row);
    }
}
