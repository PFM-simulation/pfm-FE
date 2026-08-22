'use client';

import React, { useMemo, useState } from 'react';
import { GalleryListPage } from './GalleryListPage';
import { useRouter } from 'next/navigation';
import { getErrorMessage } from '@/lib/cmsUtils';
import { useAllCmsRecordsQuery } from '@/hooks/useCmsQueries';

interface GalleryPostSummary {
  id: number;
  created_at: string;
  title: string; title_ko?: string;
  content?: string | null;
  content_ko?: string | null;
  thumbnail_url?: string | null;
  thumbnail_asset_id?: number | string | null;
}

export function GalleryBoardPage() {
  const [currentPage, setCurrentPage] = useState(1);
  const [postsPerPage] = useState(9);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const router = useRouter();

  const postsQuery = useAllCmsRecordsQuery<GalleryPostSummary>('gallery');
  const { posts, totalPosts } = useMemo(() => {
      const allPosts = postsQuery.data ?? [];
      const normalizedSearch = searchQuery.trim().toLowerCase();
      const filtered = normalizedSearch
        ? allPosts.filter((post) =>
            post.title.toLowerCase().includes(normalizedSearch) ||
            (post.title_ko ?? '').toLowerCase().includes(normalizedSearch),
          )
        : allPosts;
      const sorted = [...filtered].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
      const from = (currentPage - 1) * postsPerPage;
      const to = from + postsPerPage;

      return { posts: sorted.slice(from, to), totalPosts: sorted.length };
  }, [currentPage, postsPerPage, postsQuery.data, searchQuery]);
  const error = postsQuery.error ? getErrorMessage(postsQuery.error) : null;

  const handleSearch = () => {
    setCurrentPage(1);
    setSearchQuery(searchTerm);
  };


  return (
    <GalleryListPage
      posts={posts}
      loading={postsQuery.isLoading}
      error={error}
      currentPage={currentPage}
      totalPosts={totalPosts}
      postsPerPage={postsPerPage}
      searchTerm={searchTerm}
      setSearchTerm={setSearchTerm}
      handleSearch={handleSearch}
      onPageChange={setCurrentPage}
      onPostClick={(id: number) => router.push(`/board/gallery/${id}`)}
    />
  );
}
