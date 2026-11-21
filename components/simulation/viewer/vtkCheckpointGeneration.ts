/** A resumed result can reuse frame names with different bytes; cache by checkpoint generation. */
const generations = new Map<string, string>();
const prefix = 'pfm.vtk.checkpoint.';
export function getResultCheckpointGeneration(resultId: string): string | null {
  try { return localStorage.getItem(prefix + resultId) ?? generations.get(resultId) ?? null; }
  catch { return generations.get(resultId) ?? null; }
}
export function markResultCheckpointGeneration(resultId: string, operationId: string): boolean {
  if (getResultCheckpointGeneration(resultId) === operationId) return false;
  generations.set(resultId, operationId);
  try { localStorage.setItem(prefix + resultId, operationId); } catch { /* Memory generation still protects this view. */ }
  return true;
}
