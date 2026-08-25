'use client';

import React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Paperclip, ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { buildCmsQueryKeys, deleteCmsRecord } from '@/lib/api/cms';
import { useCmsAdminUser } from '@/hooks/useCmsAdminUser';
import { useLanguage } from '@/components/providers/LanguageProvider';
import {
  getErrorMessage,
  parseCmsAssetIdList,
  resolveCmsAssetContentUrl,
  resolveCmsAssetUrl,
  resolveCmsHtmlAssetUrls,
} from '@/lib/cmsUtils';
import { invalidateCmsRecordFamily, useCmsRecordQuery } from '@/hooks/useCmsQueries';

interface Attachment { name: string; url: string; }
interface NoticeDetail {
  id: number;
  created_at: string;
  title: string; title_ko?: string;
  content: string; content_ko?: string;
  author: string;
  attachments: Attachment[] | null;
  attachment_asset_ids?: Array<number | string> | null;
}

interface NoticeDetailPageProps {
  id: string;
}

function isAttachmentCandidate(value: unknown): value is Partial<Attachment> & { url: string } {
  return !!value && typeof value === 'object' && typeof (value as Partial<Attachment>).url === 'string';
}

export function NoticeDetailPage({ id }: NoticeDetailPageProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { language } = useLanguage();
  const { adminUser } = useCmsAdminUser();

  const noticeQuery = useCmsRecordQuery<NoticeDetail>('notices', id);
  const notice = noticeQuery.data ?? null;

  // 3. 언어 선택 헬퍼
  const getContent = (data: NoticeDetail | null, field: 'title' | 'content') => {
    if (!data) return '';
    let text = '';
    if (language === 'ko' && data[`${field}_ko`]) {
      text = data[`${field}_ko`]!;
    } else {
      text = data[field];
    }
    // Replace &nbsp; and &amp;nbsp; with space
    return text.replace(/(&nbsp;|&#160;|&#xA0;|\u00A0|&amp;nbsp;)/gi, ' ');
  };

  const handleDelete = async (noticeId: number) => {
    if (window.confirm('정말로 이 공지사항을 삭제하시겠습니까?')) {
      await deleteCmsRecord('notices', noticeId);
      queryClient.removeQueries({
        queryKey: buildCmsQueryKeys.record('notices', noticeId),
        exact: true,
      });
      await invalidateCmsRecordFamily(queryClient, 'notices');
      router.push('/board/news');
    }
  };

  if (noticeQuery.isLoading) return <p className="text-center p-8">Loading notice...</p>;
  if (noticeQuery.isError) {
    return (
      <div className="space-y-4 p-8 text-center">
        <p>{getErrorMessage(noticeQuery.error, 'Notice not found.')}</p>
        <div className="flex justify-center gap-2">
          <Button variant="outline" onClick={() => void noticeQuery.refetch()}>다시 시도</Button>
          <Button variant="outline" onClick={() => router.push('/board/news')}>목록으로 돌아가기</Button>
        </div>
      </div>
    );
  }
  if (!notice) return <p className="text-center p-8">Notice not found.</p>;
  const assetAttachments = (parseCmsAssetIdList(notice.attachment_asset_ids) ?? [])
    .map(assetId => ({
      name: `Asset #${assetId}`,
      url: resolveCmsAssetContentUrl(assetId),
    }))
    .filter(file => Boolean(file.url));
  const legacyAttachments = (Array.isArray(notice.attachments) ? notice.attachments : [])
    .filter(isAttachmentCandidate)
    .map(file => ({
      name: typeof file.name === 'string' && file.name.trim() ? file.name : file.url,
      url: resolveCmsAssetUrl(file.url),
    }))
    .filter(file => Boolean(file.url));
  const attachments = assetAttachments.length > 0 ? assetAttachments : legacyAttachments;

  return (
    <div className="container px-4 sm:px-8 py-8 md:py-12">
      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
            <div className="flex-1">
              {/* 4. getContent 적용 */}
              <CardTitle>{getContent(notice, 'title')}</CardTitle>
              <div className="flex flex-col sm:flex-row sm:items-center sm:space-x-4 text-xs sm:text-sm text-muted-foreground pt-2">
                <span>작성자: {notice.author}</span>
                <span>등록일: {new Date(notice.created_at).toLocaleDateString()}</span>
              </div>
            </div>
            {adminUser && (
              <div className="flex-shrink-0 w-full sm:w-auto flex items-center gap-2">
                <Button variant="outline" onClick={() => router.push(`/board/news/${notice.id}/edit`)} className="flex-1 sm:flex-none">수정</Button>
                <Button variant="destructive" onClick={() => handleDelete(notice.id)} className="flex-1 sm:flex-none">삭제</Button>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="py-8 space-y-8">
          <div className="prose dark:prose-invert w-full max-w-full">
            {/* 4. getContent 적용 */}
            <div dangerouslySetInnerHTML={{ __html: resolveCmsHtmlAssetUrls(getContent(notice, 'content') || '') }} />
          </div>

          {attachments.length > 0 && (
            <div className="border-t pt-6">
              <h4 className="font-semibold text-primary mb-4 flex items-center gap-2"><Paperclip className="h-5 w-5" /></h4>
              <div className="space-y-2">
                {attachments.map((file, index) => (
                  <a key={index} href={file.url} target="_blank" rel="noopener noreferrer" className="flex items-center p-2 rounded-md hover:bg-muted/50 break-all">
                    <span className="text-sm text-primary underline">{file.name}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      <div className="text-center mt-8">
        <Button onClick={() => router.push('/board/news')} variant="outline">
          <ArrowLeft className="mr-2 h-4 w-4" />
          목록으로 돌아가기
        </Button>
      </div>
    </div>
  );
}
