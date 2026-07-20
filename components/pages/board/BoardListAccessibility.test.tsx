import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { GalleryListPage } from './GalleryListPage';
import { NewsPage } from './NewsPage';

vi.mock('@/components/public-site/ScrollAnimation', () => ({
  ScrollAnimation: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/providers/LanguageProvider', () => ({
  useLanguage: () => ({
    language: 'ko',
    t: (key: string) => key,
  }),
}));

describe('board list keyboard access', () => {
  it('opens a news row from the keyboard without conflating the admin actions', async () => {
    const user = userEvent.setup();
    const onPostClick = vi.fn();
    const onEdit = vi.fn();

    render(
      <NewsPage
        notices={[{
          id: 1,
          created_at: '2026-07-16T00:00:00Z',
          title: 'English title',
          title_ko: '접근 가능한 소식',
          author: 'CMSL',
          is_pinned: false,
        }]}
        loading={false}
        error={null}
        isAdmin
        currentPage={1}
        totalPosts={1}
        totalPinned={0}
        postsPerPage={10}
        searchTerm=""
        setSearchTerm={vi.fn()}
        handleSearch={vi.fn()}
        onPageChange={vi.fn()}
        onPostClick={onPostClick}
        onEdit={onEdit}
        onDelete={vi.fn()}
        onTogglePin={vi.fn()}
      />,
    );

    const opener = screen.getByRole('button', { name: '접근 가능한 소식 게시글 열기' });
    opener.focus();
    await user.keyboard('{Enter}');
    expect(onPostClick).toHaveBeenCalledWith(1);

    const editActions = screen.getAllByRole('button', { name: '접근 가능한 소식 편집' });
    await user.click(editActions[0]);
    expect(onEdit).toHaveBeenCalledWith(1);
    expect(onPostClick).toHaveBeenCalledTimes(1);

    expect(screen.getByRole('textbox', { name: '게시글 검색어' })).toHaveAttribute('name', 'news-search');
  });

  it('opens a gallery card and submits search from the keyboard', async () => {
    const user = userEvent.setup();
    const onPostClick = vi.fn();
    const handleSearch = vi.fn();

    render(
      <GalleryListPage
        posts={[{
          id: 7,
          title: 'English gallery',
          title_ko: '키보드 갤러리',
          created_at: '2026-07-16T00:00:00Z',
        }]}
        loading={false}
        error={null}
        currentPage={1}
        totalPosts={1}
        postsPerPage={9}
        searchTerm=""
        setSearchTerm={vi.fn()}
        handleSearch={handleSearch}
        onPageChange={vi.fn()}
        onPostClick={onPostClick}
      />,
    );

    const card = screen.getByRole('button', { name: '키보드 갤러리 갤러리 게시글 열기' });
    card.focus();
    await user.keyboard(' ');
    expect(onPostClick).toHaveBeenCalledWith(7);

    const search = screen.getByRole('textbox', { name: '갤러리 검색어' });
    expect(search).toHaveAttribute('name', 'gallery-search');
    search.focus();
    await user.keyboard('{Enter}');
    expect(handleSearch).toHaveBeenCalledTimes(1);
  });
});
