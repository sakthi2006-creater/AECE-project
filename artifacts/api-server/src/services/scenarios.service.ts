import { getRandomScenario } from "../lib/ethical-engine.js";

export class ScenariosService {
  generateSampleScenario(category?: string): { scenario: string; category: string } {
    return getRandomScenario(category);
  }
}
