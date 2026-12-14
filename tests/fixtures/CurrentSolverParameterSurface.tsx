import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ParameterPanel } from '@/components/pages/simulation/simulation2/ParameterPanel';
import { applyManualParameterListValues, buildReplaceManualSimulationParametersBody, buildSimulationInputPreviewBody, createManualSimulationParameterDraftFromTemplate } from '@/components/pages/simulation/simulation2/simulationParameterMappers';
import type { SimulationInputTemplateDetail } from '@/lib/api/simulations';

const noop = () => undefined;

function Surface({ template }: { template: SimulationInputTemplateDetail }) {
  const [draft, setDraft] = useState(() => createManualSimulationParameterDraftFromTemplate(template));
  const [section, setSection] = useState('nucleation');
  return <main style={{ width: '100%', minWidth: 0, padding: 8, boxSizing: 'border-box' }}>
    <nav>{['nucleation', 'anisotropy', 'diffusion', 'phase-field-parameters', 'output-configuration'].map(id => <button key={id} onClick={() => setSection(id)}>{id}</button>)}</nav>
    <ParameterPanel editableParams={draft} activeParameterSectionId={section} parameterSectionIdPrefix="current-solver"
      inputTemplates={[]} hasUnsavedChanges compositionValidationError={null} validationErrorDetails={null}
      isLoading={false} warnings={[]} onInputTemplateChange={noop} onCreateBlankParameters={noop}
      onImportHistoricalParameters={noop} onImportInputPayloadFile={noop} onConfirmParameterReview={noop}
      onParameterValueChange={(name, occurrence, value) => setDraft(current => ({ ...current,
        parameters: current.parameters.map(row => row.parameterName === name && row.occurrence === occurrence ? { ...row, value } : row) }))}
      onParameterListValueChange={(name, values) => setDraft(current => applyManualParameterListValues(current, name, values))}
    />
    <output hidden id="payload">{JSON.stringify({ preview: buildSimulationInputPreviewBody(draft, { simulationTitle: 'BrowserContract' }),
      saved: buildReplaceManualSimulationParametersBody(draft) })}</output>
  </main>;
}

fetch('/templates.json').then(response => response.json()).then((templates: SimulationInputTemplateDetail[]) => {
  const index = Number(new URLSearchParams(location.search).get('case') ?? 0);
  createRoot(document.getElementById('root')!).render(<Surface template={templates[index]} />);
});
