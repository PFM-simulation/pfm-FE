type VisualizationLogoutCleanup = () => Promise<void>;

const visualizationLogoutCleanups = new Set<VisualizationLogoutCleanup>();

/** 활성 visualization owner가 로그아웃 전 정리 작업을 등록한다. */
export function registerVisualizationLogoutCleanup(
  cleanup: VisualizationLogoutCleanup,
): () => void {
  visualizationLogoutCleanups.add(cleanup);
  return () => visualizationLogoutCleanups.delete(cleanup);
}

/**
 * token 폐기 전에 등록된 visualization request/session만 종료한다.
 * 실행 중인 Simulation/Job에는 취소 요청을 보내지 않는다.
 */
export async function closeVisualizationSessionsForLogout(): Promise<void> {
  const cleanups = Array.from(visualizationLogoutCleanups);
  await Promise.allSettled(cleanups.map(cleanup => cleanup()));
}
