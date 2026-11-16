import type { ComparisonImage, LiteratureComparisonWorkspace } from '@/lib/api/literatureComparison';
import image from './literatureImage.json';

export const resultId = '00000000-0000-4000-8000-000000000001';
export const simulationImage: ComparisonImage = {
  assetId: '00000000-0000-4000-8000-000000000002', resultId, kind: 'simulation',
  contentUrl: '/api/v1/comparison-images/00000000-0000-4000-8000-000000000002/content',
  sha256: image.sha256, byteSize: image.byteSize, width: image.width, height: image.height,
  source: null, createdAt: '2026-11-16T00:00:00Z',
  capture: { frame: { resultId, fieldName: 'iPH1', arrayAssociation: 'point', component: 'scalar', outputTimestep: 2,
    expectedContentVersion: 'a'.repeat(64), expectedPhysicalTime: 0.02 },
  overlay: { fieldName: 'rP2', contentVersion: 'b'.repeat(64), threshold: 0.1 } },
};
export const literatureImage: ComparisonImage = { ...simulationImage,
  assetId: '00000000-0000-4000-8000-000000000003', kind: 'literature',
  contentUrl: '/api/v1/comparison-images/00000000-0000-4000-8000-000000000003/content',
  source: { title: 'Synthetic image fixture — not a publication', url: 'https://example.org/paper', figure: 'Synthetic A',
    conditions: 'Independent fixture conditions', scaleBar: { length: 10, unit: 'mm', pixels: 100 } }, capture: null,
};
export const literatureWorkspace: LiteratureComparisonWorkspace = {
  schemaVersion: 'pfm.literature_comparison.v1', revision: 2, updatedAt: '2026-11-16T00:00:00Z', status: 'current',
  simulationImage, literatureImage, message: null,
  selection: { simulationImageId: simulationImage.assetId, literatureImageId: literatureImage.assetId,
    simulationView: { rotation: 90, crop: { x: 0.1, y: 0.2, width: 0.6, height: 0.7 }, zoom: 2 },
    literatureView: { rotation: 0, crop: { x: 0, y: 0, width: 1, height: 1 }, zoom: 1 },
    conditionNote: 'Qualitative comparison across different conditions.' },
};
