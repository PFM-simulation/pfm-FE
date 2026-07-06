'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { GalleryListPage } from './GalleryListPage';
import { collectAllCmsRecords } from '@/lib/api/cms';
import { useRouter } from 'next/navigation';
import { getErrorMessage } from '@/lib/cmsUtils';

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
  const [posts, setPosts] = useState<GalleryPostSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [postsPerPage] = useState(9);
  const [totalPosts, setTotalPosts] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const router = useRouter();

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const allPosts = await collectAllCmsRecords<GalleryPostSummary>('gallery');
      const normalizedSearch = searchQuery.trim().toLowerCase();
      const filtered = normalizedSearch
        ? allPosts.filter((post) =>
            post.title.toLowerCase().includes(normalizedSearch) ||
            (post.title_ko ?? '').toLowerCase().includes(normalizedSearch),
          )
        : allPosts;
      const sorted = filtered.sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
      const from = (currentPage - 1) * postsPerPage;
      const to = from + postsPerPage;

      setPosts(sorted.slice(from, to));
      setTotalPosts(sorted.length);
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [currentPage, postsPerPage, searchQuery]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  const handleSearch = () => {
    setCurrentPage(1);
    setSearchQuery(searchTerm);
  };


  return (
    <GalleryListPage
      posts={posts}
      loading={loading}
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
