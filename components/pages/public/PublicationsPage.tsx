'use client';

import React, { useState, useEffect, useRef } from 'react';
import { collectAllCmsRecords, deleteCmsRecord } from '@/lib/api/cms';
import { useCmsAdminUser } from '@/hooks/useCmsAdminUser';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScrollAnimation } from '@/components/public-site/ScrollAnimation';
import { Search, ExternalLink, Users, BookOpen, Edit, Trash2 } from 'lucide-react';
import { EditPublicationPage } from '@/components/pages/cms/EditPublicationPage';
// 1. 페이지네이션 컴포넌트를 import 합니다.
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";
import { useLanguage } from '@/components/providers/LanguageProvider'; // 1. import 추가
import { CmsImage } from '@/components/cms/CmsImage';
import { getCmsMediaUrl } from '@/lib/cmsUtils';

interface Publication {
  id: number;
  title: string;
  authors: string;
  journal: string | null;
  year: number;
  doi_link: string | null;
  image_url: string | null;
  image_asset_id?: number | string | null;
  abstract: string | null;
  is_featured: boolean;
}

type ViewMode = { mode: 'list' } | { mode: 'edit', id: number };

export function PublicationsPage() {
  const { t } = useLanguage(); // 2. useLanguage 훅 사용
  const [publications, setPublications] = useState<Publication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { adminUser } = useCmsAdminUser();
  const [view, setView] = useState<ViewMode>({ mode: 'list' });
  
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  
  const publicationRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const [highlightedPubId, setHighlightedPubId] = useState<number | null>(null);
  const [abstractExpanded, setAbstractExpanded] = useState<number | null>(null);

  // 2. 페이지네이션을 위한 state를 추가합니다.
  const [currentPage, setCurrentPage] = useState(1);
  const [postsPerPage] = useState(10); // 한 페이지에 10개의 논문을 표시

  const fetchPublications = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await collectAllCmsRecords<Publication>('publications');
      setPublications(
        data.sort((a, b) => {
          if (b.year !== a.year) return b.year - a.year;
          return Number(b.is_featured) - Number(a.is_featured);
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '논문 목록을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (view.mode === 'list') fetchPublications();
  }, [view.mode]);
  
  const handleViewClick = (id: number) => {
    const node = publicationRefs.current.get(id);
    if (node) {
      const headerOffset = 100;
      const elementPosition = node.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - headerOffset;

      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth'
      });
      setHighlightedPubId(id);
      setTimeout(() => setHighlightedPubId(null), 2000);
    }
  };

  const handleDelete = async (id: number) => {
    if (window.confirm('정말로 이 논문을 삭제하시겠습니까?')) {
      await deleteCmsRecord('publications', id);
      alert('삭제되었습니다.');
      fetchPublications();
    }
  };

  const toggleAbstract = (id: number) => {
    setAbstractExpanded(prev => (prev === id ? null : id));
  };

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    setCurrentPage(1);
    setHighlightedPubId(null);
  };

  const handleYearChange = (value: string) => {
    setSelectedYear(value);
    setCurrentPage(1);
    setHighlightedPubId(null);
  };

  const resetFilters = () => {
    setSearchTerm('');
    setSelectedYear('all');
    setCurrentPage(1);
    setHighlightedPubId(null);
  };
  
  const years = ['all', ...Array.from(new Set(publications.map(p => p.year.toString()))).sort((a, b) => parseInt(b) - parseInt(a))];

  const filteredPublications = publications.filter(pub => {
    const lowerSearchTerm = searchTerm.toLowerCase();
    const matchesSearch = !searchTerm ||
                         pub.title.toLowerCase().includes(lowerSearchTerm) ||
                         pub.authors.toLowerCase().includes(lowerSearchTerm) ||
                         pub.journal?.toLowerCase().includes(lowerSearchTerm);
    const matchesYear = selectedYear === 'all' || pub.year.toString() === selectedYear;
    return matchesSearch && matchesYear;
  });

  // 3. 페이지네이션 로직을 추가합니다.
  const totalPages = Math.ceil(filteredPublications.length / postsPerPage);
  const indexOfLastPost = currentPage * postsPerPage;
  const indexOfFirstPost = indexOfLastPost - postsPerPage;
  const currentPosts = filteredPublications.slice(indexOfFirstPost, indexOfLastPost);
  const filteredFeaturedPublications = filteredPublications.filter(publication => publication.is_featured);
  const hasActiveFilters = searchTerm.trim().length > 0 || selectedYear !== 'all';

  useEffect(() => {
    if (totalPages > 0 && currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const renderPageNumbers = () => {
    if (totalPages <= 1) return null;
    const pageNumbers = [];
    let startPage = Math.max(1, currentPage - 1);
    let endPage = Math.min(totalPages, currentPage + 1);

    if (totalPages > 3 && endPage - startPage < 2) {
      if (currentPage === 1) endPage = 3;
      else startPage = totalPages - 2;
    }
    for (let i = startPage; i <= endPage; i++) {
      pageNumbers.push(
        <PaginationItem key={i}>
          <PaginationLink
            href="#"
            aria-label={`Go to page ${i}`}
            onClick={(event) => {
              event.preventDefault();
              setCurrentPage(i);
            }}
            isActive={currentPage === i}
          >
            {i}
          </PaginationLink>
        </PaginationItem>
      );
    }
    return pageNumbers;
  };

  if (view.mode === 'edit') {
    return <EditPublicationPage publicationId={view.id} onBack={() => setView({ mode: 'list' })} />;
  }
  
  return (
    <div className="container px-4 sm:px-8 py-8 md:py-12 space-y-12">
      <ScrollAnimation>
        <div className="text-center space-y-4">
          {/* 3. 상단 텍스트 다국어 적용 */}
          <h1 className="text-3xl sm:text-4xl font-bold text-primary">{t('publications.header.title')}</h1>
          <p className="text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto">
            {t('publications.header.desc')}
          </p>
        </div>
      </ScrollAnimation>

      <ScrollAnimation delay={200}>
        <Card className="elegant-shadow">
          <CardHeader><CardTitle className="flex items-center gap-2 text-xl sm:text-2xl"><Search className="h-5 w-5" /> Search & Filter</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="col-span-1 space-y-2">
                <Label htmlFor="publication-search">Title, author, or journal</Label>
                <div className="relative">
                  <Search aria-hidden="true" className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                  <Input
                    id="publication-search"
                    name="publication-search"
                    type="search"
                    placeholder="Search publications"
                    value={searchTerm}
                    onChange={(event) => handleSearchChange(event.target.value)}
                    aria-describedby="publication-results-status"
                    className="pl-10"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="publication-year">Publication year</Label>
                <Select value={selectedYear} onValueChange={handleYearChange}>
                  <SelectTrigger id="publication-year" aria-describedby="publication-results-status">
                    <SelectValue placeholder="Select year" />
                  </SelectTrigger>
                  <SelectContent>
                    {years.map(year => <SelectItem key={year} value={year}>{year === 'all' ? 'All Years' : year}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <p id="publication-results-status" role="status" aria-live="polite" className="text-sm text-muted-foreground">
                  {filteredPublications.length} {filteredPublications.length === 1 ? 'publication' : 'publications'} found
                </p>
                <Button type="button" variant="ghost" size="sm" onClick={resetFilters} disabled={!hasActiveFilters}>
                  Clear filters
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </ScrollAnimation>
      
      {loading && <p className="text-center p-8">Loading publications...</p>}
      {error && <p className="text-center text-red-500 p-8">Error: {error}</p>}
      {!loading && !error && (
        <>
          {filteredFeaturedPublications.length > 0 && (
            <ScrollAnimation delay={300}>
              <div className="space-y-6">
                <h2 className="text-2xl sm:text-3xl font-bold text-primary">Featured Publications</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {filteredFeaturedPublications.map((pub) => {
                    const mediaUrl = getCmsMediaUrl(pub, 'image_url', 'image_asset_id');

                    return (
                      <Card key={pub.id} className="elegant-shadow smooth-transition hover:shadow-lg group relative flex flex-col">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-0 flex-grow">
                          {mediaUrl && (
                            <div className="relative h-48 sm:h-auto overflow-hidden rounded-t-lg sm:rounded-l-lg sm:rounded-r-none">
                              <CmsImage src={mediaUrl} alt={pub.title} fill className="object-cover group-hover:scale-105 smooth-transition" />
                              <div className="absolute top-2 left-2"><Badge className="bg-red-500 text-white">Featured</Badge></div>
                            </div>
                          )}
                          <div className={`p-4 sm:p-6 flex flex-col justify-between ${!mediaUrl && 'sm:col-span-2'}`}>
                            <div className="space-y-2">
                              <h3 className="font-bold text-base sm:text-lg leading-tight group-hover:text-primary smooth-transition">{pub.title}</h3>
                              <p className="text-xs sm:text-sm text-muted-foreground">{pub.authors}</p>
                              <p className="text-xs sm:text-sm font-medium">{pub.journal} ({pub.year})</p>
                            </div>
                            <div className="flex items-center justify-end mt-4 pt-4 border-t">
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-2"
                                aria-label={`View details for ${pub.title}`}
                                onClick={() => handleViewClick(pub.id)}
                              >
                                View Details
                              </Button>
                            </div>
                          </div>
                        </div>
                        {adminUser && <div className="absolute top-2 right-2 sm:top-4 sm:right-4 space-x-2"><Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setView({ mode: 'edit', id: pub.id })}><Edit className="h-4 w-4" /></Button><Button variant="destructive" size="icon" className="h-8 w-8" onClick={() => handleDelete(pub.id)}><Trash2 className="h-4 w-4" /></Button></div>}
                      </Card>
                    );
                  })}
                </div>
              </div>
            </ScrollAnimation>
          )}

          <ScrollAnimation delay={400}>
            <div className="space-y-6">
              <h2 className="text-2xl sm:text-3xl font-bold text-primary">All Publications ({filteredPublications.length})</h2>
              <div className="space-y-4">
                {filteredPublications.length === 0 && (
                  <div className="rounded-xl border border-dashed bg-muted/20 px-5 py-10 text-center" role="status">
                    <h3 className="text-lg font-semibold">No publications match these filters</h3>
                    <p className="mt-2 text-sm text-muted-foreground">
                      Clear the search and year filter to return to the complete publication list.
                    </p>
                    {hasActiveFilters && (
                      <Button type="button" variant="outline" className="mt-5" onClick={resetFilters}>
                        Show all publications
                      </Button>
                    )}
                  </div>
                )}
                {currentPosts.map((pub) => (
                  <Card 
                    key={pub.id}
                    ref={(node) => {
                      if (node) publicationRefs.current.set(pub.id, node);
                      else publicationRefs.current.delete(pub.id);
                    }}
                    className={`elegant-shadow smooth-transition group relative ${highlightedPubId === pub.id ? 'ring-2 ring-primary ring-offset-2' : ''}`}
                  >
                    <CardContent className="p-4 sm:p-6">
                      <div className="flex flex-col sm:flex-row items-start gap-4">
                        <div className="flex-1 space-y-2">
                          <span className="text-xs sm:text-sm text-muted-foreground">{pub.year}</span>
                          <h3 className="font-bold text-base sm:text-lg leading-tight group-hover:text-primary smooth-transition">{pub.title}</h3>
                          <div className="space-y-1">
                            <p className="text-xs sm:text-sm text-muted-foreground"><Users className="inline h-3 w-3 mr-1" />{pub.authors}</p>
                            <p className="text-xs sm:text-sm font-medium"><BookOpen className="inline h-3 w-3 mr-1" />{pub.journal}</p>
                          </div>
                          {pub.abstract && (
                            <div className="pt-2 mt-2">
                              <p
                                id={`publication-abstract-${pub.id}`}
                                className={`text-sm text-muted-foreground leading-relaxed transition-all duration-300 ${abstractExpanded === pub.id ? 'max-h-screen' : 'max-h-12 overflow-hidden'}`}
                              >
                                {pub.abstract}
                              </p>
                              <Button
                                type="button"
                                variant="link"
                                size="sm"
                                aria-expanded={abstractExpanded === pub.id}
                                aria-controls={`publication-abstract-${pub.id}`}
                                aria-label={`${abstractExpanded === pub.id ? 'Hide' : 'Show'} abstract for ${pub.title}`}
                                onClick={() => toggleAbstract(pub.id)}
                                className="text-primary h-auto p-0 mt-1"
                              >
                                {abstractExpanded === pub.id ? 'Hide abstract' : 'Show abstract'}
                              </Button>
                            </div>
                          )}
                        </div>
                        <div className="flex flex-row sm:flex-col gap-2 w-full sm:w-auto">
                          {pub.doi_link && <Button asChild size="sm" variant="outline" className="gap-2 w-full"><a href={pub.doi_link} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-3 w-3" />DOI</a></Button>}
                          {adminUser && (
                            <>
                              <Button variant="outline" size="sm" className="gap-2 w-full" onClick={() => setView({ mode: 'edit', id: pub.id })}><Edit className="h-3 w-3" />Edit</Button>
                              <Button variant="destructive" size="sm" className="gap-2 w-full" onClick={() => handleDelete(pub.id)}><Trash2 className="h-3 w-3" />Delete</Button>
                            </>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              
              {/* 5. 페이지네이션 UI를 추가합니다. */}
              {totalPages > 1 && (
                <div className="mt-8">
                  <Pagination aria-label="Publication pages">
                    <PaginationContent className="max-w-full gap-0.5">
                      <PaginationItem>
                        <PaginationPrevious
                          href="#"
                          aria-disabled={currentPage === 1}
                          tabIndex={currentPage === 1 ? -1 : undefined}
                          className="h-10 w-10 p-0 [&>span]:sr-only sm:w-auto sm:px-3 sm:[&>span]:not-sr-only"
                          onClick={(event) => {
                            event.preventDefault();
                            if (currentPage > 1) setCurrentPage(currentPage - 1);
                          }}
                        />
                      </PaginationItem>
                      {renderPageNumbers()}
                      <PaginationItem>
                        <PaginationNext
                          href="#"
                          aria-disabled={currentPage === totalPages}
                          tabIndex={currentPage === totalPages ? -1 : undefined}
                          className="h-10 w-10 p-0 [&>span]:sr-only sm:w-auto sm:px-3 sm:[&>span]:not-sr-only"
                          onClick={(event) => {
                            event.preventDefault();
                            if (currentPage < totalPages) setCurrentPage(currentPage + 1);
                          }}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>
              )}
            </div>
          </ScrollAnimation>
        </>
      )}
    </div>
  );
}
