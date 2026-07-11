import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '../apiClient';
import {
  canUseFeedbackFeature,
  createFeedbackForm,
  createFeedbackFormColumn,
  createFeedbackFormRow,
  deleteFeedbackForm,
  deleteFeedbackFormColumn,
  deleteFeedbackFormRow,
  getFeedbackForm,
  listFeedbackFormRows,
  listFeedbackForms,
  updateFeedbackForm,
  updateFeedbackFormColumn,
  updateFeedbackFormRow,
} from './feedbackForms';

vi.mock('../apiClient', () => ({
  ApiError: class ApiError extends Error {},
  apiRequest: vi.fn(),
  authFetch: vi.fn(),
  getRequiredPfmApiBaseUrl: vi.fn(() => 'http://pfm.test'),
}));

describe('feedbackForms API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows only admin and kmu_cmsl roles to use feedback features', () => {
    expect(canUseFeedbackFeature('admin')).toBe(true);
    expect(canUseFeedbackFeature('kmu_cmsl')).toBe(true);
    expect(canUseFeedbackFeature('user')).toBe(false);
    expect(canUseFeedbackFeature(null)).toBe(false);
  });

  it('lists forms with pagination query', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: [], page: 2, size: 10, total: 0 });

    await listFeedbackForms({ page: 2, size: 10 });

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/feedback-forms?page=2&size=10');
  });

  it('creates, gets, updates, and deletes feedback forms', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ formId: 'form 1' });

    await createFeedbackForm({ name: 'Al-Si', description: 'desc' });
    await getFeedbackForm('form/1');
    await updateFeedbackForm('form 1', { name: 'Al-Si revised' });
    await deleteFeedbackForm('form 1');

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/feedback-forms', {
      method: 'POST',
      body: JSON.stringify({ name: 'Al-Si', description: 'desc' }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/feedback-forms/form%2F1');
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/api/v1/feedback-forms/form%201', {
      method: 'PATCH',
      body: JSON.stringify({ name: 'Al-Si revised' }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(4, '/api/v1/feedback-forms/form%201', {
      method: 'DELETE',
    });
  });

  it('creates, updates, and deletes form columns with encoded ids', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ formId: 'form 1', columns: [] });

    await createFeedbackFormColumn('form/1', {
      name: 'cooling_rate',
      dataType: 'number',
      isRequired: true,
      displayOrder: 10,
    });
    await updateFeedbackFormColumn('form/1', 'column 1', { name: 'comment' });
    await deleteFeedbackFormColumn('form/1', 'column 1');

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/feedback-forms/form%2F1/columns', {
      method: 'POST',
      body: JSON.stringify({
        name: 'cooling_rate',
        dataType: 'number',
        isRequired: true,
        displayOrder: 10,
      }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(
      2,
      '/api/v1/feedback-forms/form%2F1/columns/column%201',
      {
        method: 'PATCH',
        body: JSON.stringify({ name: 'comment' }),
      },
    );
    expect(apiRequest).toHaveBeenNthCalledWith(
      3,
      '/api/v1/feedback-forms/form%2F1/columns/column%201',
      {
        method: 'DELETE',
      },
    );
  });

  it('lists and mutates rows with job filter and string values', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: [], page: 1, size: 50, total: 0 });

    await listFeedbackFormRows('form/1', { page: 1, size: 50, jobId: 'job/1' });
    await createFeedbackFormRow('form/1', {
      jobId: 'job/1',
      values: { 'column-1': '42' },
    });
    await updateFeedbackFormRow('form/1', 'row 1', { values: { 'column-1': '43' } });
    await deleteFeedbackFormRow('form/1', 'row 1');

    expect(apiRequest).toHaveBeenNthCalledWith(
      1,
      '/api/v1/feedback-forms/form%2F1/rows?page=1&size=50&jobId=job%2F1',
    );
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/feedback-forms/form%2F1/rows', {
      method: 'POST',
      body: JSON.stringify({
        jobId: 'job/1',
        values: { 'column-1': '42' },
      }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/api/v1/feedback-forms/form%2F1/rows/row%201', {
      method: 'PATCH',
      body: JSON.stringify({ values: { 'column-1': '43' } }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(4, '/api/v1/feedback-forms/form%2F1/rows/row%201', {
      method: 'DELETE',
    });
  });
});
