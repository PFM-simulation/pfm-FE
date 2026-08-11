import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CmslClusterGenerator } from '@/components/pages/cmsl-cluster/CmslClusterGenerator';
import { LanguageProvider } from '@/components/providers/LanguageProvider';
import type { AuthUser } from '@/lib/auth';
import { authTokenStorage } from '@/lib/authTokenStorage';

vi.mock('@/components/simulation/viewer/VtkResultViewer', async () => {
  const React = await import('react');

  return {
    VtkResultViewer: ({
      fieldName,
      onFirstTimestepLoaded,
    }: {
      fieldName: string;
      onFirstTimestepLoaded?: () => void;
    }) => {
      React.useEffect(() => {
        onFirstTimestepLoaded?.();
      }, [onFirstTimestepLoaded]);

      return <div role="img" aria-label={`VTK viewer: ${fieldName}`} />;
    },
  };
});

const standardUser: AuthUser = {
  userId: 'user-1',
  loginId: 'researcher',
  email: 'researcher@example.com',
  emailVerified: true,
  emailVerifiedAt: '2026-08-10T00:00:00Z',
  name: 'Researcher',
  role: 'user',
  status: 'active',
};

function renderGenerator({ dismissSshDialog = true } = {}) {
  if (dismissSshDialog) {
    authTokenStorage.claimSessionFlag('cmsl-cluster.ssh-prompt');
  }

  const result = render(
    <LanguageProvider>
      <CmslClusterGenerator user={standardUser} />
    </LanguageProvider>,
  );

  return result;
}

describe('CmslClusterGenerator', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('updates the derived element count from the Elements tab', async () => {
    const user = userEvent.setup();
    renderGenerator();

    await user.click(screen.getByRole('tab', { name: 'Elements' }));
    const elementsInput = screen.getByLabelText('Elements CSV');
    await user.clear(elementsInput);
    await user.type(elementsInput, 'AL, SI, MG');

    expect(screen.getByLabelText('nABT')).toHaveValue('3');
    expect(screen.getByLabelText('Preview')).toHaveTextContent('NABT=3');
  });

  it('keeps generated controls free of emoji glyphs', () => {
    const { container } = renderGenerator();

    expect(container).not.toHaveTextContent('\u{269B}\u{FE0F}');
    expect(container).not.toHaveTextContent('\u{1F9EA}');
    expect(container).not.toHaveTextContent('\u{1F4E6}');
  });

  it('keeps the generator tabs inside the editor navigation sidebar', () => {
    renderGenerator();

    expect(screen.getByRole('complementary', { name: 'Generator sections' })).toContainElement(
      screen.getByRole('tablist', { name: 'Generator sections' }),
    );
  });

  it('moves through the sidebar tabs with vertical arrow keys', async () => {
    const user = userEvent.setup();
    renderGenerator();

    const thermoTab = screen.getByRole('tab', { name: 'Thermo Data' });
    thermoTab.focus();
    await user.keyboard('{ArrowDown}');

    expect(screen.getByRole('tab', { name: 'Elements', selected: true })).toHaveFocus();
  });

  it('expands the editor over both sidebars and resizes the shell height', () => {
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 960,
      height: 960,
      top: 0,
      right: 960,
      bottom: 960,
      left: 0,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    try {
      const { container } = renderGenerator();
      const editorWorkspace = container.querySelector<HTMLElement>('[data-cluster-editor-workspace="true"]');
      const generatorShell = container.querySelector<HTMLElement>('[data-cluster-generator-shell="true"]');
      const leftHandle = screen.getByRole('separator', { name: 'Resize editor left edge' });
      const rightHandle = screen.getByRole('separator', { name: 'Resize editor right edge' });
      const heightHandle = screen.getByRole('separator', { name: 'Resize editor height' });

      fireEvent.pointerDown(leftHandle, { pointerId: 1, clientX: 200 });
      fireEvent.pointerMove(leftHandle, { pointerId: 1, clientX: 150 });
      fireEvent.pointerUp(leftHandle, { pointerId: 1, clientX: 150 });
      fireEvent.pointerDown(rightHandle, { pointerId: 2, clientX: 200 });
      fireEvent.pointerMove(rightHandle, { pointerId: 2, clientX: 260 });
      fireEvent.pointerUp(rightHandle, { pointerId: 2, clientX: 260 });
      fireEvent.pointerDown(heightHandle, { pointerId: 3, clientY: 100 });
      fireEvent.pointerMove(heightHandle, { pointerId: 3, clientY: 148 });
      fireEvent.pointerUp(heightHandle, { pointerId: 3, clientY: 148 });

      expect(editorWorkspace?.style.getPropertyValue('--cluster-workspace-left-expansion')).toBe('50px');
      expect(editorWorkspace?.style.getPropertyValue('--cluster-workspace-right-expansion')).toBe('60px');
      expect(generatorShell?.style.getPropertyValue('--cluster-workbench-height')).toBe('1008px');
      expect(leftHandle).toHaveAttribute('aria-valuenow', '50');
      expect(rightHandle).toHaveAttribute('aria-valuenow', '60');
      expect(heightHandle).toHaveAttribute('aria-valuenow', '1008');
    } finally {
      rectSpy.mockRestore();
    }
  });

  it('supports keyboard resizing and accessible limits', async () => {
    const user = userEvent.setup();
    const { container } = renderGenerator();
    const editorWorkspace = container.querySelector<HTMLElement>('[data-cluster-editor-workspace="true"]');
    const generatorShell = container.querySelector<HTMLElement>('[data-cluster-generator-shell="true"]');
    const leftHandle = screen.getByRole('separator', { name: 'Resize editor left edge' });
    const rightHandle = screen.getByRole('separator', { name: 'Resize editor right edge' });
    const heightHandle = screen.getByRole('separator', { name: 'Resize editor height' });

    leftHandle.focus();
    await user.keyboard('{End}');
    rightHandle.focus();
    await user.keyboard('{End}');
    heightHandle.focus();
    await user.keyboard('{Home}');

    expect(editorWorkspace?.style.getPropertyValue('--cluster-workspace-left-expansion')).toBe('184px');
    expect(editorWorkspace?.style.getPropertyValue('--cluster-workspace-right-expansion')).toBe('540px');
    expect(generatorShell?.style.getPropertyValue('--cluster-workbench-height')).toBe('820px');
    expect(leftHandle).toHaveAttribute('aria-valuemax', '184');
    expect(rightHandle).toHaveAttribute('aria-valuemax', '540');
    expect(heightHandle).toHaveAttribute('aria-valuemin', '820');
    expect(heightHandle).toHaveAttribute('aria-valuemax', String(Number.MAX_SAFE_INTEGER));
  });

  it('renders exactly one parameter control in every parameter row across tabs', async () => {
    const user = userEvent.setup();
    const { container } = renderGenerator();
    const tabNames = [
      'Thermo Data',
      'Elements',
      'Phases',
      'Process',
      'Domain',
      'Phase-Field',
      'Nucleation',
      'Diffusion',
      'Anisotropy',
      'Output',
      'Batch',
    ];

    for (const tabName of tabNames) {
      await user.click(screen.getByRole('tab', { name: tabName }));
      const rows = container.querySelectorAll<HTMLElement>(
        '[role="tabpanel"]:not([hidden]) [data-cluster-parameter-row="true"]',
      );

      expect(rows.length).toBeGreaterThan(0);
      rows.forEach(row => {
        expect(row.querySelectorAll('input, textarea, [role="combobox"]')).toHaveLength(1);
      });
    }
  });

  it('keeps SSH and lab-server controls invisible without elevated access', () => {
    renderGenerator();

    expect(screen.queryByRole('tab', { name: 'Remote' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Lab workspace' })).not.toBeInTheDocument();
  });

  it('does not claim executable validation without the Cluster generator contract', async () => {
    const user = userEvent.setup();
    renderGenerator();

    await user.click(screen.getByRole('button', { name: 'Validate' }));

    expect(screen.getByText('Basic draft fields are present. Executable validation requires the Cluster generator.')).toBeInTheDocument();
  });

  it('opens the SSH dialog on first mount and clears sensitive fields after mock connection', async () => {
    const user = userEvent.setup();
    renderGenerator({ dismissSshDialog: false });

    expect(screen.getByRole('dialog', { name: 'Connect SSH session' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('SSH account')).toHaveFocus());

    await user.type(screen.getByLabelText('SSH account'), 'cmsl-user');
    await user.type(screen.getByLabelText('SSH password'), 'temporary-secret');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    await user.type(screen.getByLabelText('OTP'), '123456');
    await user.click(screen.getByRole('button', { name: 'Verify and connect' }));

    expect(screen.queryByRole('dialog', { name: 'Connect SSH session' })).not.toBeInTheDocument();
    expect(screen.getByText(/SSH: Mock connected/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reconnect SSH' }));
    expect(screen.getByLabelText('SSH password')).toHaveValue('');
    expect(screen.getByLabelText('OTP')).toHaveValue('');
  });

  it('shows the automatic SSH prompt only once in the current auth session', async () => {
    const firstRender = renderGenerator({ dismissSshDialog: false });

    expect(await screen.findByRole('dialog', { name: 'Connect SSH session' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    firstRender.unmount();

    renderGenerator({ dismissSshDialog: false });
    expect(screen.queryByRole('dialog', { name: 'Connect SSH session' })).not.toBeInTheDocument();
  });

  it('clears sensitive fields on Escape and restores focus to a stable connection action', async () => {
    const user = userEvent.setup();
    renderGenerator({ dismissSshDialog: false });

    await user.type(await screen.findByLabelText('SSH account'), 'cmsl-user');
    await user.type(screen.getByLabelText('SSH password'), 'temporary-secret');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    await user.type(screen.getByLabelText('OTP'), '123456');
    await user.keyboard('{Escape}');

    const connectButton = screen.getByRole('button', { name: 'Connect SSH' });
    await waitFor(() => expect(connectButton).toHaveFocus());
    await user.click(connectButton);
    expect(screen.getByLabelText('SSH password')).toHaveValue('');
    expect(screen.getByLabelText('OTP')).toHaveValue('');
  });

  it('returns modal focus to the Visualization tab when compact layout hides header actions', async () => {
    const user = userEvent.setup();
    renderGenerator({ dismissSshDialog: false });
    const headerConnectButton = screen.getByText('Connect SSH', { selector: 'button' });
    const visualizationTab = screen.getByText('Visualization').closest('button');
    expect(visualizationTab).not.toBeNull();
    if (!visualizationTab) throw new Error('Visualization tab is missing.');
    const headerActions = headerConnectButton.parentElement;
    expect(headerActions).not.toBeNull();
    if (headerActions) headerActions.style.display = 'none';

    await user.keyboard('{Escape}');

    await waitFor(() => expect(visualizationTab).toHaveFocus());
  });

  it('loads a selected SSH file into the VTK.js visualization mock', async () => {
    const user = userEvent.setup();
    renderGenerator({ dismissSshDialog: false });

    await user.type(screen.getByLabelText('SSH account'), 'cmsl-user');
    await user.type(screen.getByLabelText('SSH password'), 'temporary-secret');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    await user.type(screen.getByLabelText('OTP'), '123456');
    await user.click(screen.getByRole('button', { name: 'Verify and connect' }));
    await user.click(screen.getByRole('tab', { name: 'Visualization' }));
    await user.click(screen.getByRole('button', { name: /temperature_000240\.vtr/ }));
    await user.click(screen.getByRole('button', { name: 'Open in VTK.js' }));

    expect(screen.getByLabelText('PFM VTK.js visualization')).toHaveAttribute('data-vtk-viewer-mock', 'true');
    expect(screen.getAllByText('temperature_000240.vtr').length).toBeGreaterThan(0);
    expect(await screen.findByText('Mock dataset loaded')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open in VTK.js' }));
    expect(screen.getByText('Mock dataset loaded')).toBeInTheDocument();
    expect(screen.queryByText('VTK.js is rendering a network-free mock dataset for the selected SSH file.')).not.toBeInTheDocument();
  });
});
