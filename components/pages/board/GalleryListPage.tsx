import React from 'react';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollAnimation } from '@/components/public-site/ScrollAnimation';
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";
import { useLanguage } from '@/components/providers/LanguageProvider'; // 1. 경로 확인 (또는 '@/context/LanguageContext')
import { CmsImage } from '@/components/cms/CmsImage';
import { getCmsMediaUrl, getFirstCmsHtmlImageUrl } from '@/lib/cmsUtils';

interface Post {
  id: number;
  thumbnail_url?: string | null;
  thumbnail_asset_id?: number | string | null;
  title: string;
  title_ko?: string;
  content?: string | null;
  content_ko?: string | null;
  created_at: string;
}

interface GalleryListPageProps {
  posts: Post[];
  loading: boolean;
  error: string | null;
  currentPage: number;
  totalPosts: number;
  postsPerPage: number;
  searchTerm: string;
  setSearchTerm: (value: string) => void;
  handleSearch: () => void;
  onPageChange: (page: number) => void;
  onPostClick: (id: number) => void;
}

export function GalleryListPage({ 
  posts, loading, error,
  currentPage, totalPosts, postsPerPage, 
  searchTerm, setSearchTerm, handleSearch, onPageChange, onPostClick 
}: GalleryListPageProps) {
  const { language, t } = useLanguage(); // 2. t 함수 가져오기

  const getTitle = (post: Post) => {
    if (language === 'ko' && post.title_ko) return post.title_ko;
    return post.title;
  };

  const getPreviewImageUrl = (post: Post) => {
    const primaryContent = language === 'ko' && post.content_ko ? post.content_ko : post.content;
    const secondaryContent = primaryContent === post.content ? post.content_ko : post.content;

    return getFirstCmsHtmlImageUrl(primaryContent)
      || getFirstCmsHtmlImageUrl(secondaryContent)
      || getCmsMediaUrl(post, 'thumbnail_url', 'thumbnail_asset_id')
      || '/images/logo.png';
  };

  const totalPages = Math.ceil(totalPosts / postsPerPage);

  const renderPageNumbers = () => {
    if (totalPages <= 1) return null;
    const pageNumbers = [];
    const maxPagesToShow = 5;
    let startPage = Math.max(1, currentPage - Math.floor(maxPagesToShow / 2));
    const endPage = Math.min(totalPages, startPage + maxPagesToShow - 1);

    if (endPage - startPage + 1 < maxPagesToShow) {
      startPage = Math.max(1, endPage - maxPagesToShow + 1);
    }
    for (let i = startPage; i <= endPage; i++) {
      pageNumbers.push(
        <PaginationItem key={i}>
          <PaginationLink href="#" onClick={(e) => { e.preventDefault(); onPageChange(i); }} isActive={currentPage === i}>
            {i}
          </PaginationLink>
        </PaginationItem>
      );
    }
    return pageNumbers;
  };

  return (
    <div className="container px-4 sm:px-8 py-8 md:py-12 space-y-8">
      <ScrollAnimation>
        <div className="text-center space-y-4">
          {/* 3. 헤더 텍스트 다국어 적용 */}
          <h1 className="text-3xl sm:text-4xl font-bold text-primary">{t('gallery.header.title')}</h1>
          <p className="text-lg sm:text-xl text-muted-foreground">
            {t('gallery.header.desc')}
          </p>
        </div>
      </ScrollAnimation>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-2 max-w-lg mx-auto">
        <Input 
          aria-label="갤러리 검색어"
          name="gallery-search"
          type="text" 
          placeholder="제목으로 검색..." 
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
        />
        <Button onClick={handleSearch} className="w-full sm:w-auto">검색</Button>
      </div>

      {loading && <p className="text-center p-8">{t('common.loading')}</p>}
      {error && <p className="text-center text-red-500 p-8">Error: {error}</p>}

      {!loading && !error && (
        <div className="space-y-8">
          {posts && posts.length > 0 ? (
            <ScrollAnimation delay={100}>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                {posts.map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    aria-label={`${getTitle(post)} 갤러리 게시글 열기`}
                    className="group min-h-11 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    onClick={() => onPostClick(post.id)}
                  >
                  <Card className="overflow-hidden elegant-shadow smooth-transition hover:shadow-lg motion-reduce:transition-none">
                    <div className="aspect-video overflow-hidden border-b relative">
                      <CmsImage
                        src={getPreviewImageUrl(post)}
                        alt={getTitle(post)}
                        fill
                        className="object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <CardHeader className="p-4">
                      <CardTitle className="truncate text-base sm:text-lg">{getTitle(post)}</CardTitle>
                      <CardDescription className="text-xs sm:text-sm">{new Date(post.created_at).toLocaleDateString()}</CardDescription>
                    </CardHeader>
                  </Card>
                  </button>
                ))}
              </div>
            </ScrollAnimation>
          ) : (
            <div className="text-center py-12">
              <p className="text-muted-foreground">게시물이 없습니다.</p>
            </div>
          )}
          
          {totalPages > 1 && (
            <Pagination>
              <PaginationContent>
                <PaginationItem><PaginationPrevious href="#" onClick={(e) => { e.preventDefault(); if (currentPage > 1) onPageChange(currentPage - 1); }} /></PaginationItem>
                {renderPageNumbers()}
                <PaginationItem><PaginationNext href="#" onClick={(e) => { e.preventDefault(); if (currentPage < totalPages) onPageChange(currentPage + 1); }} /></PaginationItem>
              </PaginationContent>
            </Pagination>
          )}
        </div>
      )}
    </div>
  );
}
