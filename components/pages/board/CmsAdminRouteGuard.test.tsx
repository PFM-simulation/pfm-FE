import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CmsAdminRouteGuard } from './CmsAdminRouteGuard';

const mocks = vi.hoisted(() => ({
  useCmsAdminUser: vi.fn(),
}));

vi.mock('@/hooks/useCmsAdminUser', () => ({
  useCmsAdminUser: mocks.useCmsAdminUser,
}));

describe('CmsAdminRouteGuard', () => {
  beforeEach(() => {
    mocks.useCmsAdminUser.mockReset();
  });

  it('does not mount editor content while authorization is unresolved', () => {
    const editorMount = vi.fn();
    mocks.useCmsAdminUser.mockReturnValue({
      adminUser: null,
      loading: true,
      accessState: 'loading',
    });

    function Editor() {
      editorMount();
      return <div>Secret editor fields</div>;
    }

    render(
      <CmsAdminRouteGuard returnTo="/board/news/12/edit" safeHref="/board/news">
        <Editor />
      </CmsAdminRouteGuard>,
    );

    expect(screen.getByRole('status')).toHaveTextContent('편집 권한을 확인하는 중입니다.');
    expect(editorMount).not.toHaveBeenCalled();
    expect(screen.queryByText('Secret editor fields')).not.toBeInTheDocument();
  });

  it('keeps editor content hidden and offers login only to anonymous visitors', () => {
    mocks.useCmsAdminUser.mockReturnValue({
      adminUser: null,
      loading: false,
      accessState: 'anonymous',
    });

    render(
      <CmsAdminRouteGuard returnTo="/board/news/12/edit" safeHref="/board/news">
        <div>Secret editor fields</div>
      </CmsAdminRouteGuard>,
    );

    expect(screen.getByRole('heading', { name: '관리자 로그인이 필요합니다' })).toBeInTheDocument();
    expect(screen.queryByText('Secret editor fields')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: '게시판으로 돌아가기' })).toHaveAttribute('href', '/board/news');
    expect(screen.getByRole('link', { name: '관리자 로그인' })).toHaveAttribute(
      'href',
      '/pfm_chat/login?next=%2Fboard%2Fnews%2F12%2Fedit',
    );
  });

  it('shows a 403 state without a login prompt to an authenticated non-admin', () => {
    mocks.useCmsAdminUser.mockReturnValue({
      adminUser: null,
      loading: false,
      accessState: 'forbidden',
    });

    render(
      <CmsAdminRouteGuard returnTo="/board/news/12/edit" safeHref="/board/news">
        <div>Secret editor fields</div>
      </CmsAdminRouteGuard>,
    );

    expect(screen.getByText('403 · Forbidden')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'CMS 관리자 권한이 없습니다' })).toBeInTheDocument();
    expect(screen.queryByText('Secret editor fields')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '관리자 로그인' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: '게시판으로 돌아가기' })).toHaveAttribute(
      'href',
      '/board/news',
    );
  });

  it('fails closed when the authorization service is unavailable', () => {
    mocks.useCmsAdminUser.mockReturnValue({
      adminUser: null,
      loading: false,
      accessState: 'error',
    });

    render(
      <CmsAdminRouteGuard returnTo="/board/news/12/edit" safeHref="/board/news">
        <div>Secret editor fields</div>
      </CmsAdminRouteGuard>,
    );

    expect(screen.getByRole('heading', { name: '편집 권한을 확인하지 못했습니다' })).toBeInTheDocument();
    expect(screen.queryByText('Secret editor fields')).not.toBeInTheDocument();
  });

  it('renders the protected editor only for an authenticated CMS admin', () => {
    mocks.useCmsAdminUser.mockReturnValue({
      adminUser: { userId: 'admin-1', loginId: 'admin', role: 'admin' },
      loading: false,
      accessState: 'authorized',
    });

    render(
      <CmsAdminRouteGuard returnTo="/board/news/12/edit" safeHref="/board/news">
        <div>Authorized editor</div>
      </CmsAdminRouteGuard>,
    );

    expect(screen.getByText('Authorized editor')).toBeInTheDocument();
  });
});
