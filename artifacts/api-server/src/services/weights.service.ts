import {
  WeightsRepository,
  type EthicalWeightsRecord,
} from "../repositories/weights.repository.js";

export class WeightsService {
  constructor(private readonly weightsRepo: WeightsRepository) {}

  async getWeights(workspaceId?: number): Promise<EthicalWeightsRecord> {
    return this.weightsRepo.getLatest(workspaceId);
  }

  async updateWeights(
    weights: EthicalWeightsRecord,
    scope?: { workspaceId?: number | null; updatedByUserId?: number | null },
  ): Promise<EthicalWeightsRecord> {
    return this.weightsRepo.save(weights, scope);
  }
}
