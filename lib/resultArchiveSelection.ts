/** Choose actual saved labels across their ordered catalog, never interpolate times or infer phase events. */
export function selectArchiveLabels(labels: readonly number[], displayed: number | null, limit = 8): number[] {
  if (!Number.isInteger(limit) || limit < 3 || limit > 16 || !labels.length || labels.length > 1024
    || labels.some(value => !Number.isSafeInteger(value) || value < 0)
    || new Set(labels).size !== labels.length) throw new Error('저장 출력 목록과 대표 프레임 개수를 확인해 주세요.');
  const sorted = [...labels].sort((a, b) => a - b);
  if (displayed !== null && !sorted.includes(displayed)) throw new Error('현재 출력이 목록에 없습니다. 결과를 새로고침해 주세요.');
  if (sorted.length <= limit) return sorted;
  const selected = new Set([0, sorted.length - 1]);
  if (displayed !== null) selected.add(sorted.indexOf(displayed));
  while (selected.size < limit) {
    let bestIndex = -1, bestDistance = -1;
    for (let index = 0; index < sorted.length; index++) {
      if (selected.has(index)) continue;
      const distance = Math.min(...Array.from(selected, chosen => Math.abs(chosen - index)));
      if (distance > bestDistance) { bestDistance = distance; bestIndex = index; }
    }
    selected.add(bestIndex);
  }
  return [...selected].sort((a, b) => a - b).map(index => sorted[index]);
}
