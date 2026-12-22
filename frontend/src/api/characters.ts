import type { Character, CharacterInput, ID } from "../types/domain";
import { http } from "./http";
import { cleanText, clone, commit, conflict, db, latency, nextId, notFound, Validator } from "./mock/db";
import { bySource } from "./source";

export interface CharactersApi {
  list(): Promise<Character[]>;
  listByFranchise(franchiseId: ID): Promise<Character[]>;
  create(input: CharacterInput): Promise<Character>;
  update(id: ID, patch: Partial<CharacterInput>): Promise<Character>;
  remove(id: ID): Promise<Character>;
}

/*
 * Live: matches backend/src/modules/characters/character.route.ts today.
 * Note: GET /api/characters/:id currently means "characters of franchise :id".
 * A clearer future shape is GET /api/franchises/:id/characters (see Backend Map).
 */
const live: CharactersApi = {
  list: () => http("/api/characters"),
  listByFranchise: (franchiseId) => http(`/api/characters/${franchiseId}`),
  create: (input) => http("/api/characters", { method: "POST", body: input }),
  update: (id, patch) => http(`/api/characters/${id}`, { method: "PATCH", body: patch }),
  remove: (id) => http(`/api/characters/${id}`, { method: "DELETE" }),
};

const mock: CharactersApi = {
  async list() {
    await latency();
    return clone([...db().characters].sort((a, b) => a.id - b.id));
  },

  async listByFranchise(franchiseId) {
    await latency();
    const t = db();
    if (!t.franchises.some((f) => f.id === franchiseId)) notFound("The franchise does not exist");
    return clone(t.characters.filter((c) => c.franchise_id === franchiseId));
  },

  async create(input) {
    await latency();
    const t = db();
    new Validator()
      .require("name", cleanText(input.name), "Character name cannot be empty")
      .check("franchise_id", Number.isInteger(input.franchise_id) && input.franchise_id > 0, "Franchise ID must be greater than 0")
      .done();
    if (!t.franchises.some((f) => f.id === input.franchise_id)) {
      conflict(`Franchise with ID ${input.franchise_id} does not exist`);
    }
    const row: Character = { id: nextId(t.characters), name: input.name.trim(), franchise_id: input.franchise_id };
    t.characters.push(row);
    commit();
    return clone(row);
  },

  async update(id, patch) {
    await latency();
    const t = db();
    const row = t.characters.find((c) => c.id === id) ?? notFound(`Character with ID ${id} does not exist`);
    if (patch.name !== undefined) {
      new Validator().require("name", cleanText(patch.name), "Character name cannot be empty").done();
      row.name = patch.name.trim();
    }
    if (patch.franchise_id !== undefined && patch.franchise_id !== row.franchise_id) {
      // Composite FK (character_id, franchise_id) on figure_characters blocks moving a character that has items
      if (t.figure_characters.some((l) => l.character_id === id)) {
        conflict("Cannot move this character to another franchise because figures or accessory packs include it.");
      }
      row.franchise_id = patch.franchise_id;
    }
    commit();
    return clone(row);
  },

  async remove(id) {
    await latency();
    const t = db();
    const row = t.characters.find((c) => c.id === id) ?? notFound(`Character with ID ${id} does not exist`);
    // figure_characters_character_fkey is ON DELETE RESTRICT
    if (t.figure_characters.some((l) => l.character_id === id)) {
      conflict("Cannot delete this character because figures or accessory packs still include it.");
    }
    t.characters = t.characters.filter((c) => c.id !== id);
    commit();
    return clone(row);
  },
};

export const charactersApi = bySource("characters", live, mock);
