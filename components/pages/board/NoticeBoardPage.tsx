'use client';

import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { NewsPage } from './NewsPage';
import { deleteCmsRecord, updateCmsRecord } from '@/lib/api/cms';
import { useCmsAdminUser } from '@/hooks/useCmsAdminUser';
import { useRouter } from 'next/navigation';
import { getErrorMessage } from '@/lib/cmsUtils';
import { invalidateCmsRecordFamily, useAllCmsRecordsQuery } from '@/hooks/useCmsQueries';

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
  const queryClient = useQueryClient();
  const [currentPage, setCurrentPage] = useState(1);
  const [postsPerPage] = useState(10);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const router = useRouter();

  const noticesQuery = useAllCmsRecordsQuery<NoticeSummary>('notices');
  const { notices, totalPosts, totalPinned } = useMemo(() => {
      const allNotices = noticesQuery.data ?? [];
      const normalizedSearch = searchQuery.trim().toLowerCase();
      const filtered = normalizedSearch
        ? allNotices.filter((notice) =>
            notice.title.toLowerCase().includes(normalizedSearch) ||
            (notice.title_ko ?? '').toLowerCase().includes(normalizedSearch),
          )
        : allNotices;
      const sorted = [...filtered].sort((a, b) => {
        if (a.is_pinned !== b.is_pinned) return Number(b.is_pinned) - Number(a.is_pinned);
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
      const from = (currentPage - 1) * postsPerPage;
      const to = from + postsPerPage;

      return {
        notices: sorted.slice(from, to),
        totalPosts: sorted.length,
        totalPinned: sorted.filter((notice) => notice.is_pinned).length,
      };
  }, [currentPage, noticesQuery.data, postsPerPage, searchQuery]);
  const error = noticesQuery.error ? getErrorMessage(noticesQuery.error) : null;

  const handleSearch = () => {
    setCurrentPage(1);
    setSearchQuery(searchTerm);
  };

  const handleTogglePin = async (id: number, currentStatus: boolean) => {
    await updateCmsRecord<NoticeSummary>('notices', id, { is_pinned: !currentStatus });
    await invalidateCmsRecordFamily(queryClient, 'notices');
  };

  const handleDelete = async (id: number) => {
    if (window.confirm('정말로 이 공지사항을 삭제하시겠습니까?')) {
      await deleteCmsRecord('notices', id);
      await invalidateCmsRecordFamily(queryClient, 'notices');
    }
  };

  return (
    <NewsPage
      notices={notices}
      loading={noticesQuery.isLoading}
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
