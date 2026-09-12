import type { ProbePhaseFraction, ProbePhaseValueStatus } from './probePhaseFractions';
import styles from './AnalysisWorkspace.module.css';

const STATUS_LABELS: Record<ProbePhaseValueStatus, string> = {
  ready: '',
  loading: '불러오는 중…',
  error: '조회 실패',
  unavailable: '데이터 없음',
  'missing-array': '분율 배열 없음',
  'incompatible-grid': '같은 위치의 데이터 없음',
  'invalid-value': '유효 범위 밖의 값',
};

/** Shared desktop/mobile presentation of the confirmed Probe's local phase fractions. */
export function ProbePhaseResults({ phases }: { phases: readonly ProbePhaseFraction[] }) {
  return <section className={styles.phaseResults} aria-label="상별 분율">
    <h4>상별 분율</h4>
    {phases.length === 0 ? <p>상별 분율을 확인할 수 없습니다.</p> : (
      <dl className={styles.metrics}>
        {phases.map(phase => <div key={phase.phaseId}>
          <dt>{phase.phaseName}</dt>
          <dd>
            {phase.value !== null && <span>{Number(phase.value.toPrecision(7))}</span>}
            {phase.status !== 'ready' && <span className={styles.phaseStatus} role={phase.status === 'loading' ? 'status' : undefined}>
              {STATUS_LABELS[phase.status]}
            </span>}
          </dd>
        </div>)}
      </dl>
    )}
  </section>;
}
