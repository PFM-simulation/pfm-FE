import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ParameterPanel } from '@/components/pages/simulation/simulation2/ParameterPanel';

afterEach(cleanup);

describe('ParameterPanel validation presentation', () => {
  it('omits the raw missing-field summary while retaining the individual input error', () => {
    const { container } = render(
      <ParameterPanel
        editableParams={{
          alloyType: null,
          inputTemplate: 'test-template',
          inputTemplateVersion: null,
          parameterDictionaryVersion: null,
          parameters: [{
            inputName: 'IM', actualInputName: null, parameterLabel: 'Grid points in X direction',
            parameterName: 'Grid points in X direction', occurrence: 1, value: null,
          }],
        }}
        activeParameterSectionId="domain-grid"
        parameterSectionIdPrefix="test-parameters"
        inputTemplates={[]}
        hasUnsavedChanges
        compositionValidationError={null}
        validationErrorDetails={{
          code: 'VALIDATION_ERROR',
          message: '입력값을 확인하세요.',
          status: 422,
          details: {
            invalidFields: Array.from({ length: 260 }, (_, index) => `parameters.${index}.value`),
            validationErrors: [{ field: 'parameters.0.value', message: '양의 정수를 입력하세요.' }],
          },
        }}
        isLoading={false}
        warnings={[]}
        onInputTemplateChange={vi.fn()}
        onCreateBlankParameters={vi.fn()}
        onImportHistoricalParameters={vi.fn()}
        onImportInputPayloadFile={vi.fn()}
        onParameterValueChange={vi.fn()}
        onParameterListValueChange={vi.fn()}
        onConfirmParameterReview={vi.fn()}
      />,
    );

    expect(screen.queryByText('저장 전 확인이 필요한 항목')).toBeNull();
    expect(container.textContent).not.toMatch(/parameters\.\d+\.value/);
    expect(screen.getByText('양의 정수를 입력하세요.').closest('[role="alert"]')?.id)
      .toBe('test-parameters-parameter-0-validation');
    expect(container.querySelector('[name="parameters.0.value"]')?.getAttribute('aria-invalid')).toBe('true');
  });
});
