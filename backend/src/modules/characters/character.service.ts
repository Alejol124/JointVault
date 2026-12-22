import type { Character, CreateCharacterDTO, UpdateCharacterDTO, ICharacterRepository } from "./character.repository.js";
import { AppError } from "../../utils/AppError.js";
import { handleDatabaseError } from "../../utils/dbErrorHandler.js";
export class CharacterService {

    constructor(
        private characterRepository: ICharacterRepository,
    ) { }

    async getAllCharacters(): Promise<Character[]> {
        return this.characterRepository.getAll();
    }

    async getByFranchiseId(franchiseId: number): Promise<Character[]> {
        const characters = await this.characterRepository.getByFranchiseId(franchiseId);
        return characters ?? [];
    }

    async create(dto: CreateCharacterDTO): Promise<Character> {
        try {
            const { name, franchise_id } = dto;

            const created = await this.characterRepository.create({
                name: name,
                franchise_id: franchise_id,
            });

            if (!created) throw new AppError("Could not create the character", 500);
            return created;

        } catch (error: any) {
            // Relaunch error if it is an AppError 
            if (error instanceof AppError) throw error;

            handleDatabaseError(error, {
                foreignKeyViolation: `Franchise with ID ${dto.franchise_id} does not exist`,
                uniqueViolation: `Character "${dto.name}" already exists in this franchise`,
            });
        }
    }

    async delete(id: number): Promise<Character> {
        try {
            const deletedCharacter = await this.characterRepository.delete(id);
            if (!deletedCharacter) {
                throw new AppError(`Character with ID ${id} does not exist`, 404);
            }
            return deletedCharacter;

        } catch (error: any) {
            if (error instanceof AppError) throw error;
            handleDatabaseError(error, {
                constraints: {
                    // ON DELETE RESTRICT from figure_characters (figures and accessory packs)
                    figure_characters_character_fkey: "Cannot delete this character because figures or accessory packs still include it.",
                },
                foreignKeyViolation: "Cannot delete this character because it still has figures associated with it.",
            })
        }
    }

    async update(id: number, dto: UpdateCharacterDTO): Promise<Character> {
        try {
            const updatedCharacter = await this.characterRepository.update(id, dto);
            if (!updatedCharacter) throw new AppError(`Character with ID ${id} does not exist`, 404);
            return updatedCharacter;
        } catch (error: any) {
            if (error instanceof AppError) throw error;
            handleDatabaseError(error, {
                constraints: {
                    characters_franchise_id_fkey: `Franchise with ID ${dto.franchise_id} does not exist`,
                    // Moving a character to another franchise: its items would point to the old franchise
                    figure_characters_character_fkey: "Cannot move this character to another franchise because figures or accessory packs include it.",
                },
                foreignKeyViolation: `Franchise with ID ${dto.franchise_id} does not exist`,
                uniqueViolation: `Character "${dto.name}" already exists in this franchise`,
            });
        }
    }
}