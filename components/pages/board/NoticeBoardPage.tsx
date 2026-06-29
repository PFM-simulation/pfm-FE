'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { NewsPage } from './NewsPage';
import { collectAllCmsRecords, deleteCmsRecord, updateCmsRecord } from '@/lib/api/cms';
import { useCmsAdminUser } from '@/hooks/useCmsAdminUser';
import { useRouter } from 'next/navigation';
import { getErrorMessage } from '@/lib/cmsUtils';

interface NoticeSummary {
  id: number;
  created_at: string;
  title: string;
  title_ko?: string;
  author: string;
  is_pinned: boolean;
}

export function NoticeBoardPage() {
  const { adminUser } = useCmsAdminUser();
  const [notices, setNotices] = useState<NoticeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [postsPerPage] = useState(10);
  const [totalPosts, setTotalPosts] = useState(0);
  const [totalPinned, setTotalPinned] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const router = useRouter();

  const fetchNotices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const allNotices = await collectAllCmsRecords<NoticeSummary>('notices');
      const normalizedSearch = searchQuery.trim().toLowerCase();
      const filtered = normalizedSearch
        ? allNotices.filter((notice) =>
            notice.title.toLowerCase().includes(normalizedSearch) ||
            (notice.title_ko ?? '').toLowerCase().includes(normalizedSearch),
          )
        : allNotices;
      const sorted = filtered.sort((a, b) => {
        if (a.is_pinned !== b.is_pinned) return Number(b.is_pinned) - Number(a.is_pinned);
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
      const from = (currentPage - 1) * postsPerPage;
      const to = from + postsPerPage;

      setNotices(sorted.slice(from, to));
      setTotalPosts(sorted.length);
      setTotalPinned(sorted.filter((notice) => notice.is_pinned).length);
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [currentPage, postsPerPage, searchQuery]);

  useEffect(() => {
    fetchNotices();
  }, [fetchNotices]);

  const handleSearch = () => {
    setCurrentPage(1);
    setSearchQuery(searchTerm);
  };

  const handleTogglePin = async (id: number, currentStatus: boolean) => {
    await updateCmsRecord<NoticeSummary>('notices', id, { is_pinned: !currentStatus });
    fetchNotices();
  };

  const handleDelete = async (id: number) => {
    if (window.confirm('정말로 이 공지사항을 삭제하시겠습니까?')) {
      await deleteCmsRecord('notices', id);
      fetchNotices();
    }
  };

  return (
    <NewsPage
      notices={notices}
      loading={loading}
      error={error}
      isAdmin={!!adminUser}
      currentPage={currentPage}
      totalPosts={totalPosts}
      totalPinned={totalPinned}
      postsPerPage={postsPerPage}
      searchTerm={searchTerm}
      setSearchTerm={setSearchTerm}
      handleSearch={handleSearch}
      onPageChange={(page) => setCurrentPage(page)}
      onPostClick={(id) => router.push(`/board/news/${id}`)}
      onEdit={(id) => router.push(`/board/news/${id}/edit`)}
      onDelete={handleDelete}
      onTogglePin={handleTogglePin}
    />
  );
}
