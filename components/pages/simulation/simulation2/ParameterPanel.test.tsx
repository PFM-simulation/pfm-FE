import type { ComponentProps } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ParameterPanel } from './ParameterPanel';
import { getManualParameterIdentityKey } from './simulationParameterMappers';

const apiMocks = vi.hoisted(() => ({
  getThermodynamicDatabasePreview: vi.fn(async (tdbFile: string) => ({
    tdbFile,
    content: 'DYNAMIC BACKEND TDB CONTENT',
    contentEncoding: 'utf-8',
    mediaType: 'text/plain',
    sizeBytes: 27,
  })),
}));

vi.mock('@/lib/api/simulations', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/simulations')>()),
  getThermodynamicDatabasePreview: apiMocks.getThermodynamicDatabasePreview,
}));

const editableParams: ComponentProps<typeof ParameterPanel>['editableParams'] = {
  alloyType: 'aluminum',
  inputTemplate: 'al-si-baseline',
  inputTemplateVersion: 'template-v1',
  parameterDictionaryVersion: 'dictionary-v1',
  parameters: [
    { parameterName: 'Alloy element', occurrence: 1, value: 'Al' },
    { parameterName: 'Alloy element', occurrence: 2, value: 'Si' },
    { parameterName: 'Cooling rate', occurrence: 1, value: '6' },
  ],
};

const parameterPanelProps = {
  editableParams,
  inputTemplates: [{ inputTemplate: 'al-si-baseline', alloyType: 'aluminum' }],
  templateDefaultTdbFile: 'Al2022_GIGA_pycalphad.TXT',
  thermodynamicDatabaseCapabilities: {
    tdbFile: 'Al2022_GIGA_pycalphad.TXT',
    elementCount: 8,
    elements: ['AL', 'CU', 'FE', 'MG', 'MN', 'NI', 'SI', 'ZN'],
    phaseCount: 3,
    phases: ['FCC_A1', 'DIAMOND_A4', 'LIQUID'],
    phaseCapabilities: [],
  },
  hasUnsavedChanges: true,
  validationErrorDetails: null,
  displayMissingFields: [],
  isLoading: false,
  warnings: [],
  onInputTemplateChange: vi.fn(),
  onCreateBlankParameters: vi.fn(),
  onImportHistoricalParameters: vi.fn(),
  onParameterValueChange: vi.fn(),
  onParameterListValueChange: vi.fn(),
  onSaveParameters: vi.fn(),
} satisfies ComponentProps<typeof ParameterPanel>;

const officialTemplateCompositionCases = [
  {
    template: 'alfemnsi_recycle',
    elements: ['AL', 'SI', 'FE', 'MN', null],
    compositions: ['8.5D-2', '0.5D-2', '0.28D-2', null],
  },
  {
    template: 'alsi_dendritic',
    elements: ['AL', 'SI', null, null, null],
    compositions: ['0.01D0', null, null, null],
  },
  {
    template: 'alsi_eutectic',
    elements: ['AL', 'SI', null, null, null],
    compositions: ['0.125D0', null, null, null],
  },
  {
    template: 'benchmark_5comp',
    elements: ['AL', 'MG', 'ZN', 'SI', 'CU'],
    compositions: ['0.06D0', '0.025D0', '0.005D0', '0.02D0'],
  },
  {
    template: '3d_surface_nucleation',
    elements: ['FE', 'ND', 'BB', null, null],
    compositions: ['30.0D-2', '0.93D-2', null, null],
  },
  {
    template: 'spot_nucleation',
    elements: ['FE', 'ND', 'BB', null, null],
    compositions: ['30.0D-2', '0.93D-2', null, null],
  },
  {
    template: 'surface_nucleation',
    elements: ['FE', 'ND', 'BB', null, null],
    compositions: ['30.0D-2', '0.93D-2', null, null],
  },
] as const;

function getCategoryTrigger(categoryName: string, parameterCount: number) {
  const parameterLabel = parameterCount === 1 ? 'parameter' : 'parameters';
  return screen.getByRole('button', {
    name: `${categoryName}, ${parameterCount} ${parameterLabel}`,
  });
}

describe('ParameterPanel', () => {
  it('renders runtime public parameter identities without catalog keys or trace input names', () => {
    const { container } = render(<ParameterPanel {...parameterPanelProps} />);

    expect(screen.getByRole('combobox', { name: 'Input template' })).toHaveValue('al-si-baseline');
    expect(screen.getByText('aluminum')).toBeInTheDocument();
    expect(getCategoryTrigger('Elements & Composition', 1)).toBeInTheDocument();
    expect(getCategoryTrigger('Process Conditions', 1)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Periodic table for alloy elements' }))
      .toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Al (Aluminum)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Remove Si (Silicon)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('textbox', { name: 'Cooling rate' })).toHaveValue('6');
    expect(screen.queryByText(/Alloy element \(occurrence/i)).not.toBeInTheDocument();
    expect(container.querySelector('input[name="parameter-list-0"]')).not.toBeInTheDocument();
    expect(container.querySelector('input[name="parameters.0.value"]')).not.toBeInTheDocument();
    expect(container.querySelector('input[name="parameters.AB1"]')).not.toBeInTheDocument();
    expect(container.querySelector('input[name="parameters.contract"]')).not.toBeInTheDocument();
    expect(screen.queryByText('AB1')).not.toBeInTheDocument();
  });

  it('uses periodic-table selection and public parameter identity for callbacks', async () => {
    const user = userEvent.setup();
    const onInputTemplateChange = vi.fn();
    const onParameterListValueChange = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        onInputTemplateChange={onInputTemplateChange}
        onParameterListValueChange={onParameterListValueChange}
      />,
    );

    fireEvent.change(screen.getByRole('combobox', { name: 'Input template' }), {
      target: { value: '' },
    });
    expect(onInputTemplateChange).toHaveBeenCalledWith('');

    await user.click(screen.getByRole('button', { name: 'Select Fe (Iron)' }));
    expect(onParameterListValueChange)
      .toHaveBeenLastCalledWith('Alloy element', ['Al', 'Si', 'Fe']);

    await user.click(screen.getByRole('button', { name: 'Remove Si (Silicon)' }));
    expect(onParameterListValueChange).toHaveBeenLastCalledWith('Alloy element', ['Al']);
  });

  it('treats uppercase element values from an existing session as selected', async () => {
    const user = userEvent.setup();
    const onParameterListValueChange = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          parameters: [
            { parameterName: 'Number of alloy elements', occurrence: 1, value: '3' },
            { parameterName: 'Alloy element', occurrence: 1, value: 'AL' },
            { parameterName: 'Alloy element', occurrence: 2, value: 'SI' },
            { parameterName: 'Alloy element', occurrence: 3, value: 'CU' },
            { parameterName: 'Weight fraction of alloy element', occurrence: 1, value: '0.07' },
            { parameterName: 'Weight fraction of alloy element', occurrence: 2, value: '0.01' },
          ],
        }}
        onParameterListValueChange={onParameterListValueChange}
      />,
    );

    expect(screen.getByRole('button', { name: 'Remove Al (Aluminum)' }))
      .toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Remove Si (Silicon)' }))
      .toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Remove Cu (Copper)' }))
      .toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Remove Al (Aluminum)' }));
    expect(onParameterListValueChange).toHaveBeenCalledWith('Alloy element', ['Si', 'Cu']);
    expect(onParameterListValueChange).toHaveBeenCalledWith(
      'Weight fraction of alloy element',
      ['0.01'],
    );
    expect(onParameterListValueChange).not.toHaveBeenCalledWith(
      'Alloy element',
      ['AL', 'SI', 'CU', 'Al'],
    );
  });

  it.each(officialTemplateCompositionCases)(
    'limits selected elements to nABT for the $template template',
    ({ template, elements, compositions }) => {
      const defaultParameters = [
        { parameterName: 'Number of alloy elements', occurrence: 1, value: String(elements.filter(Boolean).length) },
        ...elements.map((value, index) => ({
          parameterName: 'Alloy element',
          occurrence: index + 1,
          value,
        })),
        ...compositions.map((value, index) => ({
          parameterName: 'Weight fraction of alloy element',
          occurrence: index + 1,
          value,
        })),
      ];
      const defaults = new Map(defaultParameters.map(parameter => [
        getManualParameterIdentityKey(parameter),
        parameter.value,
      ]));
      const draftParameters = defaultParameters.map(parameter => {
        if (parameter.parameterName === 'Number of alloy elements') {
          return { ...parameter, value: '2' };
        }
        if (parameter.parameterName === 'Alloy element') {
          return parameter.occurrence <= 2 ? parameter : { ...parameter, value: null };
        }
        return parameter.occurrence === 1 ? parameter : { ...parameter, value: null };
      });

      render(
        <ParameterPanel
          {...parameterPanelProps}
          editableParams={{
            ...editableParams,
            inputTemplate: template,
            parameters: draftParameters,
          }}
          parameterDefaults={defaults}
          thermodynamicDatabaseCapabilities={{
            ...parameterPanelProps.thermodynamicDatabaseCapabilities,
            elements: ['AL', 'B', 'CU', 'FE', 'MG', 'MN', 'ND', 'SI', 'ZN'],
          }}
        />,
      );

      expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(2);
      expect(screen.getByText('2 selected')).toBeInTheDocument();
    },
  );

  it('normalizes whitespace and legacy comma values and removes case-insensitive duplicates', async () => {
    const user = userEvent.setup();
    const onParameterListValueChange = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          parameters: [
            { parameterName: 'Number of alloy elements', occurrence: 1, value: '4' },
            { parameterName: 'Alloy element', occurrence: 1, value: ' AL, si, al, CU ' },
            { parameterName: 'Weight fraction of alloy element', occurrence: 1, value: '0.07' },
            { parameterName: 'Weight fraction of alloy element', occurrence: 2, value: '0.02' },
            { parameterName: 'Weight fraction of alloy element', occurrence: 3, value: '0.01' },
          ],
        }}
        onParameterListValueChange={onParameterListValueChange}
      />,
    );

    expect(screen.getByText('3 selected')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Remove Al (Aluminum)' })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Select Fe (Iron)' }));

    expect(onParameterListValueChange).toHaveBeenCalledWith(
      'Alloy element',
      ['Al', 'Si', 'Cu', 'Fe'],
    );
    expect(onParameterListValueChange).toHaveBeenCalledWith(
      'Weight fraction of alloy element',
      ['0.07', '0.02', null],
    );
  });

  it('keeps an unsupported legacy element removable', async () => {
    const user = userEvent.setup();
    const onParameterListValueChange = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          parameters: [
            { parameterName: 'Alloy element', occurrence: 1, value: 'AL' },
            { parameterName: 'Alloy element', occurrence: 2, value: 'TI' },
          ],
        }}
        onParameterListValueChange={onParameterListValueChange}
      />,
    );

    const removeTitanium = screen.getByRole('button', { name: 'Remove Ti (Titanium)' });
    expect(removeTitanium).toBeEnabled();
    await user.click(removeTitanium);
    expect(onParameterListValueChange).toHaveBeenCalledWith('Alloy element', ['Al']);
  });

  it('does not duplicate an explicitly persisted VA automatic component', async () => {
    const user = userEvent.setup();
    const onParameterListValueChange = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          parameters: [
            { parameterName: 'Alloy element', occurrence: 1, value: 'AL' },
            { parameterName: 'Alloy element', occurrence: 2, value: 'VA' },
            { parameterName: 'Alloy element', occurrence: 3, value: 'SI' },
            { parameterName: 'Weight fraction of alloy element', occurrence: 1, value: '0.07' },
          ],
        }}
        onParameterListValueChange={onParameterListValueChange}
      />,
    );

    expect(screen.getByText('2 selected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Al (Aluminum)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Si (Silicon)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Select Fe (Iron)' }));

    expect(onParameterListValueChange).toHaveBeenCalledWith(
      'Alloy element',
      ['Al', 'Si', 'Fe'],
    );
    expect(onParameterListValueChange).toHaveBeenCalledWith(
      'Weight fraction of alloy element',
      ['0.07', null],
    );
  });

  it('keeps a known element selected when there is one current value', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          parameters: [
            { parameterName: 'Alloy element', occurrence: 1, value: 'Al' },
          ],
        }}
      />,
    );

    expect(screen.getByRole('button', { name: 'Remove Al (Aluminum)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByText('1 selected')).toBeInTheDocument();
  });

  it('omits null repeated values from periodic-table selection', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          parameters: [
            { parameterName: 'Alloy element', occurrence: 1, value: 'Al' },
            { parameterName: 'Alloy element', occurrence: 2, value: null },
            { parameterName: 'Alloy element', occurrence: 3, value: 'Fe' },
            { parameterName: 'Alloy element', occurrence: 4, value: null },
          ],
        }}
      />,
    );

    expect(screen.getByRole('button', { name: 'Remove Al (Aluminum)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Fe (Iron)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Select Si (Silicon)' })).toBeInTheDocument();
    expect(screen.getByText('2 selected')).toBeInTheDocument();
  });

  it('keeps element count, selected elements, and compositions aligned', async () => {
    const user = userEvent.setup();
    const onParameterValueChange = vi.fn();
    const onParameterListValueChange = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          parameters: [
            { parameterName: 'Number of alloy elements', occurrence: 1, value: '2' },
            { parameterName: 'Alloy element', occurrence: 1, value: 'Al' },
            { parameterName: 'Alloy element', occurrence: 2, value: 'Si' },
            { parameterName: 'Weight fraction of alloy element', occurrence: 1, value: '0.07' },
          ],
        }}
        onParameterValueChange={onParameterValueChange}
        onParameterListValueChange={onParameterListValueChange}
      />,
    );

    expect(screen.queryByRole('textbox', { name: 'Al composition' })).not.toBeInTheDocument();
    expect(screen.getByText('Base element')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Si composition' })).toHaveValue('0.07');

    await user.click(screen.getByRole('button', { name: 'Select Fe (Iron)' }));
    expect(onParameterListValueChange).toHaveBeenNthCalledWith(
      1,
      'Alloy element',
      ['Al', 'Si', 'Fe'],
    );
    expect(onParameterListValueChange).toHaveBeenNthCalledWith(
      2,
      'Weight fraction of alloy element',
      ['0.07', null],
    );
    expect(onParameterValueChange).toHaveBeenCalledWith('Number of alloy elements', 1, '3');

    fireEvent.change(screen.getByRole('textbox', { name: 'Si composition' }), {
      target: { value: '0.08' },
    });
    expect(onParameterListValueChange).toHaveBeenLastCalledWith(
      'Weight fraction of alloy element',
      ['0.08'],
    );
  });

  it('can move the balance component while keeping remaining compositions aligned', async () => {
    const user = userEvent.setup();
    const onParameterValueChange = vi.fn();
    const onParameterListValueChange = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          parameters: [
            { parameterName: 'Number of alloy elements', occurrence: 1, value: '3' },
            { parameterName: 'Alloy element', occurrence: 1, value: 'Al' },
            { parameterName: 'Alloy element', occurrence: 2, value: 'Si' },
            { parameterName: 'Alloy element', occurrence: 3, value: 'Mg' },
            { parameterName: 'Weight fraction of alloy element', occurrence: 1, value: '0.07' },
            { parameterName: 'Weight fraction of alloy element', occurrence: 2, value: '0.005' },
          ],
        }}
        onParameterValueChange={onParameterValueChange}
        onParameterListValueChange={onParameterListValueChange}
      />,
    );

    expect(screen.getByText('Al balance: 92.5 wt%')).toBeInTheDocument();
    expect(screen.getByText('Vacancy component')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Set Si as base element' }));

    expect(onParameterListValueChange).toHaveBeenNthCalledWith(
      1,
      'Alloy element',
      ['Si', 'Al', 'Mg'],
    );
    expect(onParameterListValueChange).toHaveBeenNthCalledWith(
      2,
      'Weight fraction of alloy element',
      [null, '0.005'],
    );
    expect(onParameterValueChange).toHaveBeenCalledWith('Number of alloy elements', 1, '3');
  });

  it('accepts friendly composition drafts and blocks invalid fractions', () => {
    const { rerender } = render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          parameters: [
            { parameterName: 'Number of alloy elements', occurrence: 1, value: '2' },
            { parameterName: 'Alloy element', occurrence: 1, value: 'Al' },
            { parameterName: 'Alloy element', occurrence: 2, value: 'Si' },
            { parameterName: 'Weight fraction of alloy element', occurrence: 1, value: '0.5%' },
          ],
        }}
      />,
    );

    expect(screen.getByRole('textbox', { name: 'Si composition' })).toHaveValue('0.5%');
    expect(screen.getByRole('button', { name: 'Save parameters' })).toBeEnabled();

    rerender(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          parameters: [
            { parameterName: 'Number of alloy elements', occurrence: 1, value: '2' },
            { parameterName: 'Alloy element', occurrence: 1, value: 'Al' },
            { parameterName: 'Alloy element', occurrence: 2, value: 'Si' },
            { parameterName: 'Weight fraction of alloy element', occurrence: 1, value: '5' },
          ],
        }}
      />,
    );

    expect(screen.getByRole('textbox', { name: 'Si composition' }))
      .toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Save parameters' })).toBeDisabled();
  });

  it('keeps an empty focused composition draft instead of restoring the case default', () => {
    const compositionParameter = {
      parameterName: 'Weight fraction of alloy element',
      occurrence: 1,
      value: null,
    } as const;
    const defaults = new Map([
      [getManualParameterIdentityKey(compositionParameter), '30.0D-2'],
    ]);
    const paramsWithComposition = {
      ...editableParams,
      parameters: [
        { parameterName: 'Number of alloy elements', occurrence: 1, value: '2' },
        { parameterName: 'Alloy element', occurrence: 1, value: 'AL' },
        { parameterName: 'Alloy element', occurrence: 2, value: 'SI' },
        compositionParameter,
      ],
    };
    const { rerender } = render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={paramsWithComposition}
        parameterDefaults={defaults}
      />,
    );
    const input = screen.getByRole('textbox', { name: 'Si composition' });

    expect(input).toHaveValue('30.0D-2');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '' } });
    rerender(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={paramsWithComposition}
        parameterDefaults={defaults}
      />,
    );
    expect(screen.getByRole('textbox', { name: 'Si composition' })).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Find possible phases' })).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox', { name: 'Si composition' }), {
      target: { value: '0.3' },
    });
    rerender(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...paramsWithComposition,
          parameters: paramsWithComposition.parameters.map(parameter => (
            parameter.parameterName === 'Weight fraction of alloy element'
              ? { ...parameter, value: '0.3' }
              : parameter
          )),
        }}
        parameterDefaults={defaults}
      />,
    );
    expect(screen.getByRole('textbox', { name: 'Si composition' })).toHaveValue('0.3');
    expect(screen.getByRole('button', { name: 'Find possible phases' })).toBeEnabled();
  });

  it('finds possible phases locally and replaces phase inputs with phase names', async () => {
    const user = userEvent.setup();
    const onParameterValueChange = vi.fn();
    const onParameterListValueChange = vi.fn();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        engine: 'pycalphad',
        database: 'Al2022_GIGA_pycalphad.TXT',
        alloy_system: 'Al-Si',
        components: ['AL', 'SI'],
        balance_component: 'AL',
        composition_basis: 'weight_percent',
        composition_percent: { AL: 93, SI: 7 },
        possible_phases: [
          { name: 'DIAMOND_A4', display_name: 'DIAMOND_A4' },
          { name: 'FCC_A1', display_name: 'FCC_A1' },
          { name: 'LIQUID:L', display_name: 'LIQUID:L' },
        ],
        temperature_range: {
          requested_minimum_c: 300,
          requested_maximum_c: 3000,
          calculated_minimum_c: 300,
          calculated_maximum_c: 2625,
          step_c: 25,
          tdb_valid_minimum_c: 25,
          tdb_valid_maximum_c_exclusive: 2650,
          limited_by_tdb: true,
        },
        database_repairs: [],
        calculation_ms: 42.5,
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    try {
      render(
        <ParameterPanel
          {...parameterPanelProps}
          editableParams={{
            ...editableParams,
            parameters: [
              { parameterName: 'Number of alloy elements', occurrence: 1, value: '2' },
              { parameterName: 'Alloy element', occurrence: 1, value: 'Al' },
              { parameterName: 'Alloy element', occurrence: 2, value: 'Si' },
              { parameterName: 'Weight fraction of alloy element', occurrence: 1, value: '0.07' },
              { parameterName: 'Number of phases', occurrence: 1, value: '2' },
              { parameterName: 'Initial matrix phase', occurrence: 1, value: 'PH2' },
              { parameterName: 'Phase', occurrence: 1, value: 'FCC_A1' },
              { parameterName: 'Phase', occurrence: 2, value: 'LIQUID' },
            ],
          }}
          onParameterValueChange={onParameterValueChange}
          onParameterListValueChange={onParameterListValueChange}
        />,
      );

      expect(screen.queryByRole('textbox', { name: 'Phase' })).not.toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'Number of phases' })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Find possible phases' }));

      await waitFor(() => expect(apiMocks.getThermodynamicDatabasePreview)
        .toHaveBeenCalledWith('Al2022_GIGA_pycalphad.TXT'));
      await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
      const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('/api/phase-calculator/possible-phases');
      expect(JSON.parse(String(options.body))).toEqual({
        database: 'Al2022_GIGA_pycalphad.TXT',
        phase_catalog: ['FCC_A1', 'DIAMOND_A4', 'LIQUID'],
        alloy_system: 'Al-Si',
        composition: { SI: 7 },
        composition_basis: 'weight_percent',
        database_content: 'DYNAMIC BACKEND TDB CONTENT',
      });

      expect(await screen.findByText('FCC_A1')).toBeInTheDocument();
      expect(screen.getByText('DIAMOND_A4')).toBeInTheDocument();
      expect(screen.getByText('LIQUID:L')).toBeInTheDocument();
      expect(onParameterListValueChange).toHaveBeenCalledWith(
        'Phase',
        ['LIQUID:L', 'DIAMOND_A4', 'FCC_A1'],
      );
      expect(onParameterValueChange).toHaveBeenCalledWith('Number of phases', 1, '3');
      expect(onParameterValueChange).toHaveBeenCalledWith('Initial matrix phase', 1, 'PH1');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('switches periodic elements to the selected NdFeB TDB and maps BB to B', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        templateDefaultTdbFile="Al2022_GIGA_pycalphad.TXT"
        selectedTdbFile="NDFEB_minimal.TDB"
        thermodynamicDatabaseCapabilities={{
          tdbFile: 'NDFEB_minimal.TDB',
          elementCount: 3,
          elements: ['FE', 'ND', 'B'],
          phaseCount: 6,
          phases: ['LIQUID', 'BCC_A2', 'BETA_RHOMBO_B', 'DHCP', 'FCC_A1', 'FE14ND2B'],
          phaseCapabilities: [],
        }}
        thermodynamicDatabases={['Al2022_GIGA_pycalphad.TXT', 'NDFEB_minimal.TDB']}
        editableParams={{
          ...editableParams,
          parameters: [
            { parameterName: 'Number of alloy elements', occurrence: 1, value: '3' },
            { parameterName: 'Alloy element', occurrence: 1, value: 'FE' },
            { parameterName: 'Alloy element', occurrence: 2, value: 'ND' },
            { parameterName: 'Alloy element', occurrence: 3, value: 'BB' },
            { parameterName: 'Weight fraction of alloy element', occurrence: 1, value: '30.0D-2' },
            { parameterName: 'Weight fraction of alloy element', occurrence: 2, value: '0.93D-2' },
          ],
        }}
      />,
    );

    expect(screen.getByText(/NDFEB_minimal\.TDB: FE, ND, B/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove B (Boron)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Select Al (Aluminum)' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Find possible phases' })).toBeEnabled();
  });

  it('emits periodic-table B as the NdFeB runtime symbol BB', async () => {
    const user = userEvent.setup();
    const onParameterListValueChange = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        selectedTdbFile="NDFEB_minimal.TDB"
        thermodynamicDatabaseCapabilities={{
          tdbFile: 'NDFEB_minimal.TDB',
          elementCount: 3,
          elements: ['FE', 'ND', 'B'],
          phaseCount: 6,
          phases: ['LIQUID', 'BCC_A2', 'BETA_RHOMBO_B', 'DHCP', 'FCC_A1', 'FE14ND2B'],
          phaseCapabilities: [],
        }}
        editableParams={{
          ...editableParams,
          parameters: [
            { parameterName: 'Number of alloy elements', occurrence: 1, value: '2' },
            { parameterName: 'Alloy element', occurrence: 1, value: 'FE' },
            { parameterName: 'Alloy element', occurrence: 2, value: 'ND' },
            { parameterName: 'Weight fraction of alloy element', occurrence: 1, value: '30.0D-2' },
          ],
        }}
        onParameterListValueChange={onParameterListValueChange}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Select B (Boron)' }));

    expect(onParameterListValueChange).toHaveBeenCalledWith(
      'Alloy element',
      ['Fe', 'Nd', 'BB'],
    );
    expect(onParameterListValueChange).toHaveBeenCalledWith(
      'Weight fraction of alloy element',
      ['30.0D-2', null],
    );
  });

  it('uses dynamic backend metadata and rejects elements unsupported by the selected TDB', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        selectedTdbFile="NI_ALLOY.TDB"
        thermodynamicDatabaseCapabilities={{
          tdbFile: 'NI_ALLOY.TDB',
          elementCount: 5,
          elements: ['CR', 'MO', 'NI', 'VA', '/-'],
          phaseCount: 3,
          phases: ['FCC_A1', 'LIQUID:L', 'SIGMA'],
          phaseCapabilities: [],
        }}
      />,
    );

    expect(screen.getByText(/NI_ALLOY\.TDB: CR, MO, NI/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Select Ni (Nickel)' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Remove Al (Aluminum)' })).toBeEnabled();
    expect(screen.getByText(/Remove elements unsupported by the selected TDB/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Find possible phases' })).toBeDisabled();
  });

  it('offers the Lab TDB catalog next to the case default without touching the parameter payload', async () => {
    const user = userEvent.setup();
    const onTdbFileChange = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        templateDefaultTdbFile="Al2022_GIGA_pycalphad.TXT"
        thermodynamicDatabases={['Al2022_GIGA_pycalphad.TXT', 'NDFEB_minimal.TDB']}
        onTdbFileChange={onTdbFileChange}
      />,
    );

    const tdbSelect = screen.getByRole('combobox', { name: 'Thermodynamic database' });
    expect(tdbSelect).toHaveValue('');
    expect(screen.getByRole('option', { name: 'Use case default (Al2022_GIGA_pycalphad.TXT)' }))
      .toBeInTheDocument();

    // catalog 는 template/family 로 좁혀지지 않으므로 다른 family 의 파일도 선택할 수 있다.
    await user.selectOptions(tdbSelect, 'NDFEB_minimal.TDB');
    expect(onTdbFileChange).toHaveBeenCalledWith('NDFEB_minimal.TDB');

    await user.click(screen.getByRole('button', { name: 'Save parameters' }));
    expect(parameterPanelProps.onSaveParameters).toHaveBeenCalled();
  });

  it('renders the selected TDB file and clears it back to the case default', async () => {
    const user = userEvent.setup();
    const onTdbFileChange = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        thermodynamicDatabases={['Al2022_GIGA_pycalphad.TXT', 'NDFEB_minimal.TDB']}
        selectedTdbFile="NDFEB_minimal.TDB"
        onTdbFileChange={onTdbFileChange}
      />,
    );

    const tdbSelect = screen.getByRole('combobox', { name: 'Thermodynamic database' });
    expect(tdbSelect).toHaveValue('NDFEB_minimal.TDB');
    expect(screen.getByRole('option', {
      name: 'Use case default (Al2022_GIGA_pycalphad.TXT)',
    })).toBeInTheDocument();

    await user.selectOptions(tdbSelect, '');
    expect(onTdbFileChange).toHaveBeenCalledWith(null);
  });

  it('keeps the TDB control usable while the catalog is loading or failed', () => {
    const { rerender } = render(
      <ParameterPanel
        {...parameterPanelProps}
        isLoadingThermodynamicDatabases
      />,
    );

    const loadingSelect = screen.getByRole('combobox', { name: 'Thermodynamic database' });
    expect(loadingSelect).toBeDisabled();
    expect(loadingSelect).toHaveAccessibleDescription(
      'Loading the Lab thermodynamic database list...',
    );

    rerender(
      <ParameterPanel
        {...parameterPanelProps}
        thermodynamicDatabaseError="랩서버 연동이 일시적으로 불가합니다"
      />,
    );

    // catalog 실패는 안내로만 노출하고 기본 TDB 실행 경로를 막지 않는다.
    const failedSelect = screen.getByRole('combobox', { name: 'Thermodynamic database' });
    expect(failedSelect).toBeEnabled();
    expect(failedSelect).toHaveAccessibleDescription('랩서버 연동이 일시적으로 불가합니다');
  });

  it('hides the TDB control until an official case is selected', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{ ...editableParams, inputTemplate: null }}
        isBlankTemplateSelected
      />,
    );

    expect(screen.queryByRole('combobox', { name: 'Thermodynamic database' })).not.toBeInTheDocument();
  });

  it('maps only indexed parameter validation errors to the matching public field', () => {
    const { container } = render(
      <ParameterPanel
        {...parameterPanelProps}
        validationErrorDetails={{
          code: 'VALIDATION_ERROR',
          status: 422,
          message: 'Invalid parameters',
          details: {
            invalidFields: ['parameters[1].value', 'parameters.contract'],
            validationErrors: [
              { field: 'parameters[1].value', message: 'Check the second alloy element.' },
              { field: 'parameters.contract', message: 'Legacy contract.' },
            ],
          },
        }}
      />,
    );

    expect(screen.getByRole('textbox', { name: 'Si composition' }))
      .toHaveAttribute('aria-invalid', 'true');
    expect(container.querySelector('input[name="parameters.contract"]')).not.toBeInTheDocument();
  });

  it('permits a partial template snapshot to be saved with null values', async () => {
    const user = userEvent.setup();
    const onSaveParameters = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          parameters: editableParams.parameters.map(parameter => ({ ...parameter, value: null })),
        }}
        onSaveParameters={onSaveParameters}
      />,
    );

    const saveButton = screen.getByRole('button', { name: /save|저장/i });
    expect(saveButton).toBeEnabled();
    await user.click(saveButton);
    expect(onSaveParameters).toHaveBeenCalledOnce();
  });

  it('keeps accordion keyboard focus while toggling a parameter category', async () => {
    const user = userEvent.setup();
    render(<ParameterPanel {...parameterPanelProps} autoFocusFirstParameter />);
    const trigger = getCategoryTrigger('Elements & Composition', 1);

    trigger.focus();
    await user.keyboard(' ');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveFocus();
  });

  it('disables saving until an official template has been selected', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          alloyType: null,
          inputTemplate: null,
          inputTemplateVersion: null,
          parameterDictionaryVersion: 'dictionary-v1',
          parameters: [],
        }}
      />,
    );

    expect(screen.getByRole('button', { name: /save|저장/i })).toBeDisabled();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('shows the case default as a placeholder hint for a null parameter value', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          parameters: [
            { parameterName: 'Alloy element', occurrence: 1, value: 'Al' },
            { parameterName: 'Alloy element', occurrence: 2, value: 'Si' },
            { parameterName: 'Cooling rate', occurrence: 1, value: null },
          ],
        }}
        parameterDefaults={new Map([[getManualParameterIdentityKey({ parameterName: 'Cooling rate', occurrence: 1 }), '-5.0E+00']])}
      />,
    );

    expect(screen.getByRole('textbox', { name: 'Cooling rate' })).toHaveAttribute(
      'placeholder',
      '-5.0E+00',
    );
    expect(screen.getByText(/Case default: -5.0E\+00|케이스 기본값: -5.0E\+00/)).toBeInTheDocument();
  });

  it('shows guidance for an unresolved legacy matrix phase reference', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        validationErrorDetails={{
          code: 'VALIDATION_ERROR',
          status: 422,
          message: '구 시뮬레이션 파라미터 마이그레이션에 실패했습니다.',
          details: {
            invalidFields: ['parameters.matrixPhase'],
            validationErrors: [
              {
                field: 'parameters.matrixPhase',
                reason: 'matrix_phase_context_unresolved',
                message: '구 Matrix를 PHn 참조로 바꾸려면 phase 집합을 함께 지정해야 합니다.',
              },
            ],
          },
        }}
      />,
    );

    expect(screen.getByText(/Number of phases|"Number of phases"/i)).toBeInTheDocument();
  });

  it('groups Lab templates, one blank template, and one historical-record action', async () => {
    const user = userEvent.setup();
    const onInputTemplateChange = vi.fn();
    const onCreateBlankParameters = vi.fn();
    const onImportHistoricalParameters = vi.fn();
    const { container } = render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          alloyType: null,
          inputTemplate: null,
          inputTemplateVersion: null,
          parameterDictionaryVersion: 'dictionary-v1',
          parameters: [],
        }}
        onInputTemplateChange={onInputTemplateChange}
        onCreateBlankParameters={onCreateBlankParameters}
        onImportHistoricalParameters={onImportHistoricalParameters}
      />,
    );

    const templateSelect = screen.getByRole('combobox', { name: 'Input template' });
    expect(Array.from(container.querySelectorAll('optgroup')).map(group => group.label)).toEqual([
      'Lab server templates',
      'Blank template',
      'Past experiment records',
    ]);
    expect(screen.getByRole('option', { name: 'al-si-baseline' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Load past experiment data|과거 실험 데이터 불러오기/ }))
      .toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Start with blank parameters|모든 파라미터를 비우고 시작/ }))
      .toBeInTheDocument();

    await user.selectOptions(templateSelect, 'al-si-baseline');
    await user.selectOptions(templateSelect, '__create-blank-template__');
    await user.selectOptions(templateSelect, '__import-historical-template__');

    expect(onInputTemplateChange).toHaveBeenCalledWith('al-si-baseline');
    expect(onImportHistoricalParameters).toHaveBeenCalledOnce();
    expect(onCreateBlankParameters).toHaveBeenCalledOnce();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('shows dictionary fields for the blank template without inventing a saveable template id', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          alloyType: null,
          inputTemplate: null,
          inputTemplateVersion: null,
          parameterDictionaryVersion: 'dictionary-v1',
          parameters: editableParams.parameters.map(parameter => ({
            ...parameter,
            value: null,
          })),
        }}
        isBlankTemplateSelected
      />,
    );

    expect(screen.getByRole('combobox', { name: 'Input template' }))
      .toHaveValue('__create-blank-template__');
    expect(screen.getByText('Select an element from the periodic table.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Select Al (Aluminum)' }))
      .toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('textbox', { name: 'Cooling rate' })).toHaveValue('');
    expect(screen.getByRole('button', { name: /save|저장/i })).toBeDisabled();
  });
});
