import { createRoot } from 'react-dom/client';
import { ResultQualityDetails } from '@/components/simulation/evidence/ResultQualityDetails';
import { attachAssessment, completeAssessment, incompleteAssessment, nonfiniteAssessment, qualityAssessmentSource } from './resultQualityAssessment';

// Production component and CSS with synthetic source data, no API calls or simulation controls.
const source = qualityAssessmentSource();
const scenario = new URLSearchParams(location.search).get('scenario');
if (scenario === 'success') attachAssessment(source, completeAssessment);
if (scenario === 'failure') {
  Object.assign(source.coverage, { validCount: 4, nonfiniteCount: 1 });
  Object.assign(source.quality!, { validCount: 4, nonfiniteCount: 1, completeSupport: false, sampleFraction: .75 });
  attachAssessment(source, nonfiniteAssessment);
}
if (scenario === 'abstain') {
  source.scope = 'roi';
  source.quality!.completeSupport = false;
  attachAssessment(source, incompleteAssessment);
}
if (scenario === 'invalid') attachAssessment(source, { ...completeAssessment, physicalStatus: 'success' });
createRoot(document.getElementById('root')!).render(
  <main className="mx-auto w-full max-w-xl p-3"><ResultQualityDetails source={source} /></main>,
);
