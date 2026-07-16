import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { CmsAssetPickerDialog } from './CmsAssetPickerDialog';

vi.mock('@/components/pages/cms/CmsAssetBrowser', () => ({
  CmsAssetBrowser: ({ onSelectAsset }: { onSelectAsset: (asset: { assetId: number }) => void }) => (
    <button type="button" onClick={() => onSelectAsset({ assetId: 7 })}>
      테스트 자산 선택
    </button>
  ),
}));

describe('CmsAssetPickerDialog', () => {
  it('constrains the modal and exposes a keyboard-scrollable asset region', () => {
    render(
      <CmsAssetPickerDialog
        open
        onOpenChange={vi.fn()}
        onSelectAsset={vi.fn()}
        title="이미지 자산 선택"
      />,
    );

    const dialog = screen.getByRole('dialog', { name: '이미지 자산 선택' });
    expect(dialog).toHaveClass('flex', 'min-h-0', 'overflow-hidden');
    expect(dialog.className).toContain('100dvh');

    const browserRegion = screen.getByRole('region', { name: '이미지 자산 선택 탐색기' });
    expect(browserRegion).toHaveAttribute('tabindex', '0');
    expect(browserRegion).toHaveClass('min-h-0', 'flex-1', 'overflow-y-auto', 'overscroll-contain');
  });

  it('selects an asset and closes through the shared dialog callback', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onSelectAsset = vi.fn();

    render(
      <CmsAssetPickerDialog
        open
        onOpenChange={onOpenChange}
        onSelectAsset={onSelectAsset}
      />,
    );

    await user.click(screen.getByRole('button', { name: '테스트 자산 선택' }));

    expect(onSelectAsset).toHaveBeenCalledWith({ assetId: 7 });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('returns focus to the exact opener after selecting an asset', async () => {
    const user = userEvent.setup();

    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>자산 선택 열기</button>
          <button type="button">다른 작업</button>
          <CmsAssetPickerDialog
            open={open}
            onOpenChange={setOpen}
            onSelectAsset={vi.fn()}
          />
        </>
      );
    }

    render(<Harness />);

    const opener = screen.getByRole('button', { name: '자산 선택 열기' });
    await user.click(opener);
    await user.click(await screen.findByRole('button', { name: '테스트 자산 선택' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
  });
});
