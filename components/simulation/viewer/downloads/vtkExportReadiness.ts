import type { AnalysisInstance } from '../analysis/analysisTypes';
import type { VtkExportRequest } from './vtkDownloadTypes';

function analysisUnavailableReason(instance: AnalysisInstance, fields: string[]): string | undefined {
  if (instance.source.kind !== 'original') return '분석 결과 연결은 지원하지 않습니다. 원본 입력을 선택한 뒤 다운로드 창을 다시 열어 주세요.';
  if (!instance.field.trim() || !fields.includes(instance.field)) {
    return '분석 입력 field를 불러와 선택한 뒤 다운로드 창을 다시 열어 주세요.';
  }
  if (instance.type === 'probe' && (!instance.config.coordinate || !instance.config.coordinate.every(Number.isFinite))) {
    return '프로브 위치를 먼저 지정한 뒤 다운로드 창을 다시 열어 주세요.';
  }
  if (instance.type === 'calculator' && !instance.config.expression.trim()) {
    return '계산식과 입력 field를 먼저 설정한 뒤 다운로드 창을 다시 열어 주세요.';
  }
  return undefined;
}

/** Checks frozen input prerequisites without reading a catalog/body or calculating any arrays. */
export function getVtkExportUnavailableReason({ settings, kind, instanceId }: VtkExportRequest): string | undefined {
  if (kind === 'profile' && (!settings.profile.start || !settings.profile.end)) {
    return '프로파일의 시작·종료 위치를 먼저 지정한 뒤 다운로드 창을 다시 열어 주세요.';
  }
  if (kind === 'roi' && !settings.roi) return 'ROI 범위를 먼저 지정한 뒤 다운로드 창을 다시 열어 주세요.';
  if (kind !== 'analysis') return undefined;

  const target = settings.instances.find(instance => instance.id === instanceId);
  if (!target) return '분석을 먼저 설정한 뒤 다운로드 창을 다시 열어 주세요.';
  const fields = settings.availableFields;
  if (!fields.includes(target.field)) {
    // The export Worker supports a single calculator/gradient producer over original arrays.
    const producer = settings.instances.find(instance => ['calculator', 'gradient'].includes(instance.type) && instance.config.outputName === target.field);
    if (producer) {
      const reason = analysisUnavailableReason(producer, fields);
      if (reason) return reason;
      return analysisUnavailableReason(target, [...fields, target.field]);
    }
  }
  return analysisUnavailableReason(target, fields);
}
