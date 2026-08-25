import React, { useRef } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Mail, GraduationCap, Building, Award } from 'lucide-react';
import { Member } from '@/types';
import { CmsImage } from '@/components/cms/CmsImage';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { getMemberPositionLabel } from '@/components/public-site/peopleCategories';
import { getCmsMediaUrl } from '@/lib/cmsUtils';

interface MemberDetailModalProps {
  member: Member | null;
  onClose: () => void;
}

export function MemberDetailModal({ member, onClose }: MemberDetailModalProps) {
  const { t } = useLanguage();
  const openerRef = useRef<HTMLElement | null>(null);

  if (!member) return null;
  const researchTopics = member.research_focus.split(' / ').map(topic => topic.trim()).filter(Boolean);
  const memberImageUrl = getCmsMediaUrl(member, 'image_url', 'image_asset_id');

  const restoreOpenerFocus = () => {
    const opener = openerRef.current;
    openerRef.current = null;
    queueMicrotask(() => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    });
  };
    
  return (
    <Dialog
      open={!!member}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
          restoreOpenerFocus();
        }
      }}
    >
      <DialogContent
        aria-modal="true"
        className="max-h-[90vh] w-[90vw] max-w-2xl overflow-y-auto border-0 bg-transparent p-0 shadow-none"
        onOpenAutoFocus={() => {
          if (document.activeElement instanceof HTMLElement) {
            openerRef.current = document.activeElement;
          }
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreOpenerFocus();
        }}
      >
        <Card className="w-full elegant-shadow animate-in zoom-in-95">
          <CardHeader className="flex flex-col items-center space-y-4 p-4 text-center sm:flex-row sm:space-y-0 sm:space-x-8 sm:p-8 sm:text-left">
            <CmsImage
              src={memberImageUrl}
              alt={member.name}
              width={160}
              height={208}
              sizes="(min-width: 640px) 160px, 128px"
              className="w-32 h-40 sm:w-40 sm:h-52 rounded-lg object-cover border flex-shrink-0"
            />
            <div className="flex-1 sm:pt-2">
              <DialogTitle className="text-3xl sm:text-4xl text-primary">{member.name}</DialogTitle>
              <DialogDescription className="text-lg sm:text-xl mt-1">
                {getMemberPositionLabel(member.position, t)}
              </DialogDescription>
              <div className="flex items-center justify-center sm:justify-start gap-2 mt-4 sm:mt-6 text-sm sm:text-base text-muted-foreground">
                <Mail className="h-5 w-5" />
                <span>{member.email}</span>
              </div>
            </div>
          </CardHeader>
          {/* --- ⬇️ CardHeader와의 중복 여백을 제거하기 위해 pt-0 추가 ⬇️ --- */}
          <CardContent className="px-4 pb-6 sm:px-8 sm:pb-8 space-y-6 pt-0">
            <div className="space-y-3">
              <h4 className="font-semibold text-primary flex items-center gap-2">
                <GraduationCap className="h-5 w-5" /> {t('members.detail.researchFocus')}
              </h4>
              {/* ⬇️ 단순 <p> 태그 대신 리스트 형식으로 변경 */}
              <ul className="grid grid-cols-1 gap-2">
                {researchTopics.map((topic, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <span className="text-primary mt-1.5 h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                    {topic}
                  </li>
                ))}
              </ul>
            </div>
             {/* --- ⬇️ 모바일에서 1열, md 이상에서 2열로 변경 ⬇️ --- */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
              <div className="space-y-2">
                <h4 className="font-semibold text-primary flex items-center gap-2"><Building className="h-5 w-5" /> {t('members.detail.education')}</h4>
                <ul className="list-disc list-inside text-muted-foreground space-y-1">
                  {(member.education || []).map((edu, i) => <li key={i}>{edu}</li>)}
                </ul>
              </div>
              <div className="space-y-2">
                <h4 className="font-semibold text-primary flex items-center gap-2"><Award className="h-5 w-5" /> {t('members.detail.experienceAwards')}</h4>
                <ul className="list-disc list-inside text-muted-foreground space-y-1">
                  {(member.awards || []).map((award, i) => <li key={i}>{award}</li>)}
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>
      </DialogContent>
    </Dialog>
  );
}
