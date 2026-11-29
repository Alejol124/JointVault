import type { Figure, IFigureRepository } from "./figure.repository.js";
// import { AppError } from "../../utils/AppError.js";
// import { handleDatabaseError } from "../../utils/dbErrorHandler.js";

export class FigureService {

    constructor(
        private figureRepository: IFigureRepository,
    ) { }

    async getAllFigures(): Promise<Figure[]> {
        return this.figureRepository.getAll();
    }

}
