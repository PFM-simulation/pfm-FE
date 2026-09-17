import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

import { AdminMobileTabNavigation } from '@/components/pages/admin/AdminMobileTabNavigation';

const labels: Record<string, string> = {
  'admin.title': 'PFM 관리자 콘솔',
  'admin.navigation.open': '관리 작업 열기',
  'admin.navigation.description': '관리 작업을 선택하세요.',
  'admin.tabs.system': '시스템',
  'admin.tabs.requests': '요청',
  'admin.tabs.users': '사용자',
  'admin.tabs.simulations': '시뮬레이션',
  'admin.tabs.cmsPosts': 'CMS 게시물',
  'admin.tabs.cmsContent': 'CMS 콘텐츠',
  'admin.tabs.publicationPopups': '논문 팝업',
  'admin.tabs.cmsAssets': 'CMS 자산',
  'admin.tabs.feedbackSheets': '피드백 시트',
};

afterEach(cleanup);

describe('AdminMobileTabNavigation', () => {
  it('opens a modal that keeps every administrator destination reachable', () => {
    const onValueChange = vi.fn();

    render(
      <AdminMobileTabNavigation
        activeTab="overview"
        onSelectTab={onValueChange}
        translate={(key) => labels[key] ?? key}
      />,
    );

    expect(screen.queryByRole('group', { name: labels['admin.title'] })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: labels['admin.navigation.open'] }));

    expect(screen.getByRole('dialog')).toBeTruthy();
    const navigationChoices = screen.getByRole('group', { name: labels['admin.title'] });
    expect(navigationChoices).toBeTruthy();
    expect(within(navigationChoices).getAllByRole('button')).toHaveLength(9);
    expect(screen.getByRole('button', { name: labels['admin.tabs.publicationPopups'] })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: labels['admin.tabs.cmsAssets'] }));

    expect(onValueChange).toHaveBeenCalledWith('cms-assets');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
