import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { WorkbenchResultMode, WorkbenchTab } from './types';
import { ContextPanel } from './ContextPanel';

describe('ContextPanel focus persistence', () => {
  it('moves focus into the newly active persisted context panel', async () => {
    const user = userEvent.setup();

    function ControlledContextPanel() {
      const [activeTab, setActiveTab] = useState<WorkbenchTab>('chat');
      const [resultMode, setResultMode] = useState<WorkbenchResultMode>('explorer');

      return (
        <ContextPanel
          activeTab={activeTab}
          resultMode={resultMode}
          chatPanel={<button type="button" onClick={() => setActiveTab('results')}>Show result context</button>}
          resultPanel={<button type="button" onClick={() => setResultMode('visualization')}>Show visualization context</button>}
          visualizationPanel={<button type="button">Visualization action</button>}
        />
      );
    }

    render(<ControlledContextPanel />);

    await user.click(screen.getByRole('button', { name: 'Show result context' }));
    expect(screen.getByRole('button', { name: 'Show visualization context' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Show visualization context' }));
    expect(screen.getByRole('button', { name: 'Visualization action' })).toHaveFocus();
  });
});
