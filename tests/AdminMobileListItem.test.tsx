import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

import { MobileExpandableListItem } from '@/components/common/MobileExpandableListItem';
import { AdminMobileListItem } from '@/components/pages/admin/AdminMobileListItem';

afterEach(cleanup);

describe('AdminMobileListItem', () => {
  it('keeps secondary content closed until its icon-only details button is selected', () => {
    const onMoreClick = vi.fn();

    render(
      <AdminMobileListItem
        itemValue="item-1"
        triggerLabel="Show item details"
        summary={<p>Essential item information</p>}
        details={<p>Secondary item information</p>}
        onMoreClick={onMoreClick}
      >
        <button type="button">Existing action</button>
      </AdminMobileListItem>,
    );

    expect(screen.getByText('Essential item information')).toBeTruthy();
    expect(screen.queryByText('Secondary item information')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Existing action' })).toBeNull();

    const detailsTrigger = screen.getByRole('button', { name: 'Show item details' });
    const listItem = detailsTrigger.closest('[data-mobile-list-density]');
    const divider = detailsTrigger.closest('[data-mobile-list-item-divider]');

    expect(listItem?.getAttribute('data-mobile-list-density')).toBe('compact');
    expect(listItem?.className).toContain('rounded-none');
    expect(divider?.className).toContain('border-b');
    expect(detailsTrigger.className).toContain('h-9');
    expect(detailsTrigger.className).toContain('w-9');

    fireEvent.click(detailsTrigger);

    expect(onMoreClick).toHaveBeenCalledOnce();
    expect(screen.getByText('Secondary item information')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Existing action' })).toBeTruthy();
    expect(screen.getByText('Secondary item information')
      .closest('[data-mobile-list-details-presentation]')
      ?.getAttribute('data-mobile-list-details-presentation'))
      .toBe('attached-card');
  });

  it('keeps the generic CMS-asset list disclosure inline', () => {
    render(
      <MobileExpandableListItem
        density="compact"
        itemValue="asset-1"
        triggerLabel="Show asset details"
        summary={<p>Asset name</p>}
        details={<p>Asset details</p>}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Show asset details' }));

    const details = screen.getByText('Asset details')
      .closest('[data-mobile-list-details-presentation]');

    expect(details?.getAttribute('data-mobile-list-details-presentation')).toBe('inline');
    expect(details?.className).not.toContain('rounded-b-md');
  });
});
