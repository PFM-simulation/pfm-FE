import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  ADMIN_DEFAULT_PAGE,
  ADMIN_DEFAULT_PAGE_SIZE,
  ADMIN_MAX_PAGE_SIZE,
  applyAdminQueryUpdates,
  getAdminInvalidStatusCorrection,
  getAdminNotFoundQueryCleanup,
  getAdminSimulationSelectionReset,
  parseAdminPageParam,
  parseAdminPageSizeParam,
  readAdminUrlState,
  useAdminUrlState,
} from './adminUrlState';

const navigationMocks = vi.hoisted(() => ({
  replace: vi.fn(),
  query: 'tab=simulations&status=running&page=abc&size=999&simulationId=sim-1',
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: navigationMocks.replace }),
  useSearchParams: () => new URLSearchParams(navigationMocks.query),
}));

function AdminUrlStateProbe() {
  const state = useAdminUrlState();

  return (
    <button
      type="button"
      onClick={() => state.replaceQuery({ resultId: 'result-1', page: 2 })}
    >
      {[
        state.activeTab,
        state.simulationStatus,
        state.requestPage,
        state.requestSize,
        state.selectedSimulationId,
      ].join('|')}
    </button>
  );
}

describe('admin URL state parsers', () => {
  it('parses valid positive integer page and size params', () => {
    expect(parseAdminPageParam('3')).toBe(3);
    expect(parseAdminPageSizeParam('50')).toBe(50);
  });

  it('falls back to safe defaults for invalid page and size params', () => {
    for (const value of [null, '', 'abc', '0', '-1', '1.5', 'Infinity', 'NaN']) {
      expect(parseAdminPageParam(value)).toBe(ADMIN_DEFAULT_PAGE);
      expect(parseAdminPageSizeParam(value)).toBe(ADMIN_DEFAULT_PAGE_SIZE);
    }
  });

  it('caps page size at the admin maximum', () => {
    expect(parseAdminPageSizeParam('101')).toBe(ADMIN_MAX_PAGE_SIZE);
    expect(parseAdminPageSizeParam('999')).toBe(ADMIN_MAX_PAGE_SIZE);
  });

  it('reads normalized admin URL state from query params', () => {
    const state = readAdminUrlState(new URLSearchParams(
      'tab=simulations&status=running&page=abc&size=999&ownerUserId=user-1'
      + '&simulationId=sim-1&jobId=job-1&resultId=result-1&visualizationId=viz-1',
    ));

    expect(state).toMatchObject({
      rawStatus: 'running',
      activeTab: 'simulations',
      requestStatus: 'pending',
      simulationStatus: 'running',
      ownerUserId: 'user-1',
      selectedSimulationId: 'sim-1',
      selectedJobId: 'job-1',
      selectedResultId: 'result-1',
      selectedVisualizationId: 'viz-1',
      requestPage: ADMIN_DEFAULT_PAGE,
      requestSize: ADMIN_MAX_PAGE_SIZE,
    });
  });

  it('accepts the CMS assets tab as an admin tab', () => {
    const state = readAdminUrlState(new URLSearchParams('tab=cms-assets'));

    expect(state.activeTab).toBe('cms-assets');
  });

  it('accepts the feedback sheets tab as an admin tab', () => {
    const state = readAdminUrlState(new URLSearchParams('tab=feedback-sheets'));

    expect(state.activeTab).toBe('feedback-sheets');
  });

  it('accepts the system overview tab and uses it as the default', () => {
    expect(readAdminUrlState(new URLSearchParams('tab=overview')).activeTab)
      .toBe('overview');
    expect(readAdminUrlState(new URLSearchParams()).activeTab)
      .toBe('overview');
    expect(readAdminUrlState(new URLSearchParams('tab=invalid')).activeTab)
      .toBe('overview');
  });

  it('applies query updates while preserving unrelated params', () => {
    expect(applyAdminQueryUpdates(
      'tab=simulations&page=3&status=running&ownerUserId=user-1',
      { status: null, page: 1, simulationId: 'sim-1', ownerUserId: '' },
    )).toBe('tab=simulations&page=1&simulationId=sim-1');
  });

  it('returns correction updates for invalid tab-specific status filters', () => {
    expect(getAdminInvalidStatusCorrection({
      activeTab: 'simulations',
      rawStatus: 'pending',
    })).toEqual({ status: null, page: 1 });

    expect(getAdminInvalidStatusCorrection({
      activeTab: 'account-requests',
      rawStatus: 'running',
    })).toEqual({ status: null, page: 1 });

    expect(getAdminInvalidStatusCorrection({
      activeTab: 'users',
      rawStatus: 'running',
    })).toBeNull();
  });

  it('resets nested simulation selections only when the selected simulation changes', () => {
    expect(getAdminSimulationSelectionReset('sim-1', {
      selectedSimulationId: 'sim-2',
      selectedJobId: 'job-1',
      selectedResultId: '',
      selectedVisualizationId: '',
    })).toEqual({ jobId: null, resultId: null, visualizationId: null });

    expect(getAdminSimulationSelectionReset('sim-1', {
      selectedSimulationId: 'sim-1',
      selectedJobId: 'job-1',
      selectedResultId: 'result-1',
      selectedVisualizationId: 'viz-1',
    })).toBeNull();
  });

  it('maps not-found entities to the matching query cleanup', () => {
    expect(getAdminNotFoundQueryCleanup('simulation')).toEqual({ simulationId: null });
    expect(getAdminNotFoundQueryCleanup('job')).toEqual({ jobId: null });
    expect(getAdminNotFoundQueryCleanup('result')).toEqual({
      resultId: null,
      visualizationId: null,
    });
    expect(getAdminNotFoundQueryCleanup('visualization')).toEqual({ visualizationId: null });
  });

  it('exposes normalized state and deep-link preserving replaceQuery from the hook', () => {
    navigationMocks.replace.mockClear();
    navigationMocks.query =
      'tab=simulations&status=running&page=abc&size=999&simulationId=sim-1';

    render(<AdminUrlStateProbe />);
    const button = screen.getByRole('button', {
      name: 'simulations|running|1|100|sim-1',
    });
    fireEvent.click(button);

    expect(navigationMocks.replace).toHaveBeenCalledWith(
      '?tab=simulations&status=running&page=2&size=999&simulationId=sim-1&resultId=result-1',
      { scroll: false },
    );
  });
});
