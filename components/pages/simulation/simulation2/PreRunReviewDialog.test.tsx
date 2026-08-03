import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { PreRunReviewDialog } from './PreRunReviewDialog';

function renderDialog(overrides: Partial<React.ComponentProps<typeof PreRunReviewDialog>> = {}) {
  const props: React.ComponentProps<typeof PreRunReviewDialog> = {
    open: true,
    simulationTitle: 'Al-Si solidification',
    simulationId: 'sim-1',
    parameterCount: 8,
    hasInputPreview: true,
    warningCount: 0,
    isVerifying: false,
    error: null,
    onOpenChange: vi.fn(),
    onConfirm: vi.fn(),
    ...overrides,
  };
  render(<PreRunReviewDialog {...props} />);
  return props;
}

describe('PreRunReviewDialog', () => {
  it('reports the TDB choice to the owning page and submits it with comma-separated MPI nodes', async () => {
    const user = userEvent.setup();
    const onTdbFileChange = vi.fn();
    // TDB 선택 상태는 파라미터 편집 화면과 공유하므로 상위가 소유하고 dialog 는 controlled 다.
    const props = renderDialog({
      thermodynamicDatabases: ['AlSi.tdb', 'NdFeB.tdb'],
      tdbFile: 'NdFeB.tdb',
      onTdbFileChange,
    });

    const tdbSelect = screen.getByRole('combobox', { name: /Thermodynamic database/ });
    expect(tdbSelect).toHaveValue('NdFeB.tdb');
    await user.selectOptions(tdbSelect, 'AlSi.tdb');
    expect(onTdbFileChange).toHaveBeenCalledWith('AlSi.tdb');

    await user.type(screen.getByRole('textbox', { name: /MPI nodes/ }), ' i010:10 , i011:10 ,, ');
    await user.click(screen.getByRole('button', { name: 'Verify and run' }));

    expect(props.onConfirm).toHaveBeenCalledWith({
      title: 'Al-Si solidification',
      description: null,
      tdbFile: 'NdFeB.tdb',
      mpiNodes: ['i010:10', 'i011:10'],
    });
  });

  it('clears the shared TDB selection when the case default option is chosen', async () => {
    const user = userEvent.setup();
    const onTdbFileChange = vi.fn();
    renderDialog({
      thermodynamicDatabases: ['AlSi.tdb', 'NdFeB.tdb'],
      tdbFile: 'NdFeB.tdb',
      onTdbFileChange,
    });

    await user.selectOptions(
      screen.getByRole('combobox', { name: /Thermodynamic database/ }),
      '',
    );

    expect(onTdbFileChange).toHaveBeenCalledWith(null);
  });

  it('keeps the resource fields optional and surfaces a TDB catalog failure without blocking the run', async () => {
    const user = userEvent.setup();
    const props = renderDialog({
      thermodynamicDatabases: [],
      thermodynamicDatabaseError: '랩서버 연동이 일시적으로 불가합니다',
    });

    expect(screen.getByText('랩서버 연동이 일시적으로 불가합니다')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Verify and run' }));

    // TDB/MPI 는 optional 이므로 카탈로그 조회가 실패해도 실행을 막지 않는다.
    expect(props.onConfirm).toHaveBeenCalledWith({
      title: 'Al-Si solidification',
      description: null,
      tdbFile: null,
      mpiNodes: [],
    });
  });

  it('shows provenance limitations before a run can be confirmed', async () => {
    const user = userEvent.setup();
    const props = renderDialog();

    expect(screen.getByRole('dialog', { name: 'Review simulation run' })).toBeInTheDocument();
    expect(screen.getByText(/Al-Si solidification · sim-1/)).toBeInTheDocument();
    expect(screen.getByText('Lab request snapshot loaded')).toBeInTheDocument();
    expect(screen.getAllByText('Not provided by the current service').length).toBeGreaterThan(0);
    expect(screen.getByRole('textbox', { name: /Job title/ })).toHaveValue('Al-Si solidification');
    expect(screen.getByRole('textbox', { name: /Description/ })).toHaveValue('');

    await user.click(screen.getByRole('button', { name: 'Verify and run' }));
    expect(props.onConfirm).toHaveBeenCalledWith({
      title: 'Al-Si solidification',
      description: null,
      tdbFile: null,
      mpiNodes: [],
    });
  });

  it('allows an omitted job title and submits trimmed record metadata', async () => {
    const user = userEvent.setup();
    const props = renderDialog();
    const titleInput = screen.getByRole('textbox', { name: /Job title/ });
    const descriptionInput = screen.getByRole('textbox', { name: /Description/ });

    await user.clear(titleInput);
    expect(screen.getByRole('button', { name: 'Verify and run' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Verify and run' }));

    expect(props.onConfirm).toHaveBeenLastCalledWith({
      title: 'Al-Si solidification',
      description: null,
      tdbFile: null,
      mpiNodes: [],
    });

    await user.type(titleInput, '  Cooling-rate comparison  ');
    await user.clear(descriptionInput);
    await user.type(descriptionInput, '  Compare the slower cooling profile.  ');
    await user.click(screen.getByRole('button', { name: 'Verify and run' }));

    expect(props.onConfirm).toHaveBeenCalledWith({
      title: 'Cooling-rate comparison',
      description: 'Compare the slower cooling profile.',
      tdbFile: null,
      mpiNodes: [],
    });
  });

  it('blocks confirmation after snapshot verification reports a conflict', () => {
    renderDialog({ error: 'The Lab submission request preview changed.' });

    expect(screen.getByRole('alert')).toHaveTextContent('The Lab submission request preview changed.');
    expect(screen.getByRole('button', { name: 'Verify and run' })).toBeDisabled();
  });
});
