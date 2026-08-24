import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  collectAllCmsRecords,
  getCmsPageContent,
  updateCmsPageContent,
} from '@/lib/api/cms';
import type { CmsAssetDto } from '@/lib/api/cms';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getErrorMessage } from '@/lib/cmsUtils';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { CmsAssetPickerDialog } from '@/components/pages/cms/CmsAssetPickerDialog';
import {
  FacultyProfileEditor,
  type FacultyProfileContent,
  type FacultyTimelineItem,
} from '@/components/pages/cms/FacultyProfileEditor';

interface EditPageContentFormProps {
  pageKey: string;
  onBack: () => void;
}

interface PublicationOption {
  id: number;
  title: string;
  year: number;
  journal?: string | null;
}

interface ResearchMediaItem {
  url?: string;
  type?: string;
  alt?: string;
  [key: string]: unknown;
}

interface ResearchSectionEditor {
  heading?: string;
  heading_ko?: string;
  content?: string;
  content_ko?: string;
  images?: ResearchMediaItem[];
  [key: string]: unknown;
}

interface PageEditorContent {
  title?: string;
  title_ko?: string;
  subtitle?: string;
  subtitle_ko?: string;
  representative_media?: ResearchMediaItem;
  research_sections?: ResearchSectionEditor[];
  related_publications_title?: string;
  related_publication_ids?: number[];
  name?: string;
  department?: string;
  contact?: FacultyProfileContent['contact'];
  profile_image_asset_id?: number | string | null;
  profiles?: FacultyProfileContent[];
  education?: FacultyTimelineItem[];
  experience?: FacultyTimelineItem[];
  awards_and_honors?: FacultyTimelineItem[];
  research_interests?: string[];
  profile_image_url?: string | null;
  [key: string]: unknown;
}

type FacultyImageTarget =
  | { kind: 'professor' }
  | { kind: 'emeritus'; index: number }
  | null;

interface PageEditorFeedback {
  translationKey: string;
  detail?: string;
}

export function EditPageContentForm({ pageKey, onBack }: EditPageContentFormProps) {
  const { t } = useLanguage();
  const [content, setContent] = useState<PageEditorContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<PageEditorFeedback | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [allPublications, setAllPublications] = useState<PublicationOption[]>([]);
  const [facultyImageTarget, setFacultyImageTarget] = useState<FacultyImageTarget>(null);
  const isFacultyPage = pageKey === 'professor' || pageKey === 'emeritus';

  useEffect(() => {
    const fetchContent = async () => {
      setLoading(true);
      setLoadFailed(false);
      setFeedback(null);

      try {
        if (!isFacultyPage) {
          const pubData = await collectAllCmsRecords<PublicationOption>('publications');
          setAllPublications(pubData.sort((a, b) => b.year - a.year));
        }

        const data = await getCmsPageContent<PageEditorContent>(pageKey);

        if (data) {
          const processedContent = { ...data };

          if (pageKey === 'emeritus' && !Array.isArray(processedContent.profiles)) {
            processedContent.profiles = [];
          }

          if (!isFacultyPage) {
            if (!processedContent.research_sections) {
              processedContent.research_sections = [];
            }
            if (!processedContent.representative_media) {
              processedContent.representative_media = { url: '', type: 'image', alt: '' };
            }
          }

          setContent(processedContent);
        } else {
          if (pageKey === 'emeritus') {
            setContent({ profiles: [] });
          } else if (pageKey === 'professor') {
            setContent({});
          } else {
            setContent({ research_sections: [] });
          }
        }
      } catch (error: unknown) {
        setContent(null);
        setLoadFailed(true);
        setFeedback({
          translationKey: 'admin.cms.pageEditor.loadError',
          detail: getErrorMessage(error),
        });
      } finally {
        setLoading(false);
      }
    };
    fetchContent();
  }, [isFacultyPage, pageKey]);

  // --- Common Handlers ---
  const handleContentChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setContent(prev => (prev ? { ...prev, [name]: value } : { [name]: value }));
  };

  const handleRepresentativeChange = (field: string, value: string) => {
    setContent(prev => ({
      ...prev,
      representative_media: { ...prev?.representative_media, [field]: value }
    }));
  };

  const updateProfessorProfile = (profile: FacultyProfileContent) => {
    setContent({ ...profile });
  };

  const updateEmeritusProfile = (index: number, profile: FacultyProfileContent) => {
    setContent(previousContent => {
      const profiles = Array.isArray(previousContent?.profiles)
        ? [...previousContent.profiles]
        : [];
      profiles[index] = profile;

      return { ...(previousContent ?? {}), profiles };
    });
  };

  const addEmeritusProfile = () => {
    setContent(previousContent => ({
      ...(previousContent ?? {}),
      profiles: [
        ...(Array.isArray(previousContent?.profiles) ? previousContent.profiles : []),
        {
          name: '',
          contact: {},
          research_interests: [],
          education: [],
          experience: [],
          awards_and_honors: [],
        },
      ],
    }));
  };

  const removeEmeritusProfile = (index: number) => {
    if (!window.confirm(t('admin.cms.faculty.deleteProfileConfirm'))) return;

    setContent(previousContent => ({
      ...(previousContent ?? {}),
      profiles: (Array.isArray(previousContent?.profiles) ? previousContent.profiles : [])
        .filter((_, profileIndex) => profileIndex !== index),
    }));
  };

  const moveEmeritusProfile = (index: number, offset: -1 | 1) => {
    setContent(previousContent => {
      const profiles = Array.isArray(previousContent?.profiles)
        ? [...previousContent.profiles]
        : [];
      const targetIndex = index + offset;
      if (targetIndex < 0 || targetIndex >= profiles.length) return previousContent;

      [profiles[index], profiles[targetIndex]] = [profiles[targetIndex], profiles[index]];
      return { ...(previousContent ?? {}), profiles };
    });
  };

  const withoutProfileImage = (profile: FacultyProfileContent): FacultyProfileContent => {
    const remainingProfile = { ...profile };
    delete remainingProfile.profile_image_asset_id;
    delete remainingProfile.profile_image_url;

    return remainingProfile;
  };

  const removeFacultyImage = (target: Exclude<FacultyImageTarget, null>) => {
    if (target.kind === 'professor') {
      updateProfessorProfile(withoutProfileImage(content ?? {}));
      return;
    }

    const profile = Array.isArray(content?.profiles) ? content.profiles[target.index] : undefined;
    if (profile) updateEmeritusProfile(target.index, withoutProfileImage(profile));
  };

  const selectFacultyImage = (asset: CmsAssetDto) => {
    const target = facultyImageTarget;
    if (!target) return;

    if (target.kind === 'professor') {
      updateProfessorProfile({
        ...withoutProfileImage(content ?? {}),
        profile_image_asset_id: asset.assetId,
      });
    } else {
      const profile = Array.isArray(content?.profiles) ? content.profiles[target.index] : undefined;
      if (profile) {
        updateEmeritusProfile(target.index, {
          ...withoutProfileImage(profile),
          profile_image_asset_id: asset.assetId,
        });
      }
    }

    setFacultyImageTarget(null);
  };

  // --- Research Section Handlers (New Structure) ---
  
  // 1. 섹션 추가
  const addSection = () => {
    setContent(prev => ({
      ...prev,
      research_sections: [
        ...(prev?.research_sections || []),
        { heading: '', content: '', images: [] }
      ]
    }));
  };

  // 2. 섹션 삭제
  const removeSection = (index: number) => {
    setContent(prev => ({
      ...prev,
      research_sections: prev?.research_sections?.filter((_, i) => i !== index) || []
    }));
  };

  // 3. 섹션 내용 수정 (제목, 본문)
  const handleSectionChange = (index: number, field: string, value: string) => {
    const updatedSections = [...(content?.research_sections || [])];
    updatedSections[index] = { ...updatedSections[index], [field]: value };
    setContent(prev => ({ ...prev, research_sections: updatedSections }));
  };

  // 4. 섹션 내부 이미지 추가
  const addImageToSection = (sectionIndex: number) => {
    const updatedSections = [...(content?.research_sections || [])];
    if (!updatedSections[sectionIndex]) return;
    const currentImages = updatedSections[sectionIndex].images || [];
    updatedSections[sectionIndex].images = [...currentImages, { url: '', type: 'image', alt: '' }];
    setContent(prev => ({ ...prev, research_sections: updatedSections }));
  };

  // 5. 섹션 내부 이미지 수정
  const handleSectionImageChange = (sectionIndex: number, imageIndex: number, field: string, value: string) => {
    const updatedSections = [...(content?.research_sections || [])];
    if (!updatedSections[sectionIndex]) return;
    const updatedImages = [...(updatedSections[sectionIndex].images || [])];
    updatedImages[imageIndex] = { ...updatedImages[imageIndex], [field]: value };
    updatedSections[sectionIndex].images = updatedImages;
    setContent(prev => ({ ...prev, research_sections: updatedSections }));
  };

  // 6. 섹션 내부 이미지 삭제
  const removeImageFromSection = (sectionIndex: number, imageIndex: number) => {
    const updatedSections = [...(content?.research_sections || [])];
    if (!updatedSections[sectionIndex]) return;
    updatedSections[sectionIndex].images = updatedSections[sectionIndex].images?.filter((_, i) => i !== imageIndex) || [];
    setContent(prev => ({ ...prev, research_sections: updatedSections }));
  };

  // --- Submit Handler ---
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    try {
      await updateCmsPageContent(pageKey, content ?? {});
      setFeedback({ translationKey: 'admin.cms.pageEditor.saveSuccess' });
      setTimeout(onBack, 1500);
    } catch (err: unknown) {
      setFeedback({
        translationKey: 'admin.cms.pageEditor.saveError',
        detail: getErrorMessage(err),
      });
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <p className="p-8 text-center">{t('common.loading')}</p>;

  if (loadFailed) {
    return (
      <Card className="w-full">
        <CardHeader>
          <CardTitle>{t('admin.cms.pageEditor.title')}</CardTitle>
          <CardDescription>
            {feedback ? t(feedback.translationKey) : t('admin.cms.pageEditor.loadError')}
            {feedback?.detail ? ` ${feedback.detail}` : ''}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-end">
          <Button type="button" variant="outline" onClick={onBack}>
            {t('admin.cms.action.backToList')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>{t('admin.cms.pageEditor.title')}</CardTitle>
        <CardDescription>
          {t('admin.cms.pageEditor.descriptionPrefix')} &apos;{pageKey}&apos;{' '}
          {t('admin.cms.pageEditor.descriptionSuffix')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">

          {pageKey === 'professor' ? (
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">
                {t('admin.cms.faculty.professorHeading')}
              </h3>
              <div className="rounded-lg border p-4 md:p-6">
                <FacultyProfileEditor
                  profileId="professor-profile"
                  profile={content ?? {}}
                  onChange={updateProfessorProfile}
                  onSelectImage={() => setFacultyImageTarget({ kind: 'professor' })}
                  onRemoveImage={() => removeFacultyImage({ kind: 'professor' })}
                />
              </div>
            </div>
          ) : pageKey === 'emeritus' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">
                    {t('admin.cms.faculty.emeritusHeading')}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {t('admin.cms.faculty.emeritusOrderHint')}
                  </p>
                </div>
                <Button type="button" variant="outline" onClick={addEmeritusProfile}>
                  <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                  {t('admin.cms.faculty.addProfile')}
                </Button>
              </div>

              {(Array.isArray(content?.profiles) ? content.profiles : []).length === 0 && (
                <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                  {t('admin.cms.faculty.emeritusEmpty')}
                </p>
              )}

              {(Array.isArray(content?.profiles) ? content.profiles : []).map((profile, index, profiles) => (
                <section key={`emeritus-profile-${index}`} className="space-y-4 rounded-lg border p-4 md:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
                    <h4 className="font-semibold">
                      {t('admin.cms.faculty.profile')} #{index + 1}
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={index === 0}
                        aria-label={`${t('admin.cms.faculty.moveUp')} ${index + 1}`}
                        onClick={() => moveEmeritusProfile(index, -1)}
                      >
                        <ArrowUp className="mr-2 h-4 w-4" aria-hidden="true" />
                        {t('admin.cms.faculty.moveUp')}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={index === profiles.length - 1}
                        aria-label={`${t('admin.cms.faculty.moveDown')} ${index + 1}`}
                        onClick={() => moveEmeritusProfile(index, 1)}
                      >
                        <ArrowDown className="mr-2 h-4 w-4" aria-hidden="true" />
                        {t('admin.cms.faculty.moveDown')}
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => removeEmeritusProfile(index)}
                      >
                        <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                        {t('admin.cms.faculty.deleteProfile')}
                      </Button>
                    </div>
                  </div>
                  <FacultyProfileEditor
                    profileId={`emeritus-profile-${index}`}
                    profile={profile}
                    onChange={(nextProfile) => updateEmeritusProfile(index, nextProfile)}
                    onSelectImage={() => setFacultyImageTarget({ kind: 'emeritus', index })}
                    onRemoveImage={() => removeFacultyImage({ kind: 'emeritus', index })}
                  />
                </section>
              ))}
            </div>
          ) : (
            // =======================================================
            // 🆕 Research Page 편집 (Dynamic Sections)
            // =======================================================
            <Accordion type="multiple" defaultValue={['main-info', 'sections']} className="w-full">
              
              {/* 1. 기본 정보 (타이틀/서브타이틀/대표이미지) */}
              <AccordionItem value="main-info">
                <AccordionTrigger>{t('admin.cms.research.basicInfo')}</AccordionTrigger>
                <AccordionContent className="space-y-4 pt-2">
                  <div className="border p-4 rounded-md">
                    <Label className="mb-2 block font-semibold text-base">
                      {t('admin.cms.research.mainTitles')}
                    </Label>
                    <Tabs defaultValue="en">
                      <TabsList><TabsTrigger value="en">{t('admin.cms.research.english')}</TabsTrigger><TabsTrigger value="ko">{t('admin.cms.research.korean')}</TabsTrigger></TabsList>
                      <TabsContent value="en" className="space-y-2">
                        <div className="space-y-1"><Label>{t('admin.cms.research.title')}</Label><Input name="title" value={content?.title || ''} onChange={handleContentChange} /></div>
                        <div className="space-y-1"><Label>{t('admin.cms.research.subtitle')}</Label><Input name="subtitle" value={content?.subtitle || ''} onChange={handleContentChange} /></div>
                      </TabsContent>
                      <TabsContent value="ko" className="space-y-2">
                        <div className="space-y-1"><Label>{t('admin.cms.research.title')}</Label><Input name="title_ko" value={content?.title_ko || ''} onChange={handleContentChange} /></div>
                        <div className="space-y-1"><Label>{t('admin.cms.research.subtitle')}</Label><Input name="subtitle_ko" value={content?.subtitle_ko || ''} onChange={handleContentChange} /></div>
                      </TabsContent>
                    </Tabs>
                  </div>

                  <div className="p-4 border rounded-md space-y-3 bg-muted/20">
                    <Label className="font-bold text-primary">{t('admin.cms.research.representativeMedia')}</Label>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <Label>{t('admin.cms.research.url')}</Label>
                        <Input value={content?.representative_media?.url || ''} onChange={(e) => handleRepresentativeChange('url', e.target.value)} placeholder={t('admin.cms.research.mediaUrlPlaceholder')} />
                      </div>
                      <div className="space-y-1">
                        <Label>{t('admin.cms.research.type')}</Label>
                        <Select value={content?.representative_media?.type || 'image'} onValueChange={(val) => handleRepresentativeChange('type', val)}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent><SelectItem value="image">{t('admin.cms.research.image')}</SelectItem><SelectItem value="video">{t('admin.cms.research.video')}</SelectItem></SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* 2. 연구 섹션 (제목 > 내용 > 캐러셀) */}
              <AccordionItem value="sections">
                <AccordionTrigger className="text-lg font-bold text-primary">{t('admin.cms.research.sections')}</AccordionTrigger>
                <AccordionContent className="space-y-6 pt-4">
                  <p className="text-sm text-muted-foreground mb-4">
                    {t('admin.cms.research.sectionsDescription')}
                  </p>

                  {content?.research_sections?.map((section, idx) => (
                    <div key={idx} className="border-2 border-dashed border-primary/20 rounded-xl p-4 md:p-6 space-y-4 bg-background relative">
                      <div className="flex justify-between items-center mb-2">
                        <h3 className="font-bold text-lg">{t('admin.cms.research.section')} #{idx + 1}</h3>
                        <Button type="button" variant="destructive" size="sm" onClick={() => removeSection(idx)}>
                          <Trash2 className="w-4 h-4 mr-1" aria-hidden="true" /> {t('admin.cms.research.deleteSection')}
                        </Button>
                      </div>

                      {/* 섹션 내용 (소제목/본문) */}
                      <Tabs defaultValue="en">
                        <TabsList><TabsTrigger value="en">{t('admin.cms.research.english')}</TabsTrigger><TabsTrigger value="ko">{t('admin.cms.research.korean')}</TabsTrigger></TabsList>
                        
                        <TabsContent value="en" className="space-y-3">
                          <div className="space-y-1">
                            <Label>{t('admin.cms.research.subheading')}</Label>
                            <Input 
                              value={section.heading || ''} 
                              onChange={(e) => handleSectionChange(idx, 'heading', e.target.value)} 
                              placeholder={t('admin.cms.research.subheadingPlaceholder')}
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>{t('admin.cms.research.paragraph')}</Label>
                            <Textarea 
                              value={section.content || ''} 
                              onChange={(e) => handleSectionChange(idx, 'content', e.target.value)} 
                              rows={5}
                            />
                          </div>
                        </TabsContent>

                        <TabsContent value="ko" className="space-y-3">
                          <div className="space-y-1">
                            <Label>{t('admin.cms.research.subheading')}</Label>
                            <Input 
                              value={section.heading_ko || ''} 
                              onChange={(e) => handleSectionChange(idx, 'heading_ko', e.target.value)} 
                              placeholder={t('admin.cms.research.subheadingPlaceholder')}
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>{t('admin.cms.research.paragraph')}</Label>
                            <Textarea 
                              value={section.content_ko || ''} 
                              onChange={(e) => handleSectionChange(idx, 'content_ko', e.target.value)} 
                              rows={5}
                            />
                          </div>
                        </TabsContent>
                      </Tabs>

                      {/* 섹션별 이미지 캐러셀 관리 */}
                      <div className="bg-muted/30 p-4 rounded-lg space-y-3">
                        <Label className="font-semibold block">{t('admin.cms.research.sectionMedia')}</Label>
                        {(section.images || []).map((img, imgIdx) => (
                          <div key={imgIdx} className="flex gap-2 items-end border-b pb-2 mb-2">
                              <div className="grid grid-cols-12 gap-2 flex-1">
                                
                                {/* 1. 타입 선택 (Image / Video) - 🆕 추가된 부분 */}
                                <div className="col-span-3 space-y-1">
                                    <span className="text-xs text-muted-foreground">{t('admin.cms.research.type')}</span>
                                    <Select 
                                      value={img.type || 'image'} 
                                      onValueChange={(val) => handleSectionImageChange(idx, imgIdx, 'type', val)}
                                    >
                                      <SelectTrigger className="h-8 bg-background"><SelectValue /></SelectTrigger>
                                      <SelectContent>
                                          <SelectItem value="image">{t('admin.cms.research.image')}</SelectItem>
                                          <SelectItem value="video">{t('admin.cms.research.video')}</SelectItem>
                                      </SelectContent>
                                    </Select>
                                </div>

                                {/* 2. URL 입력 */}
                                <div className="col-span-5 space-y-1">
                                    <span className="text-xs text-muted-foreground">{t('admin.cms.research.url')}</span>
                                    <Input
                                      value={img.url}
                                      onChange={(e) => handleSectionImageChange(idx, imgIdx, 'url', e.target.value)}
                                      className="h-8 bg-background"
                                      placeholder="https://..."
                                    />
                                </div>

                                {/* 3. Alt Text 입력 */}
                                <div className="col-span-4 space-y-1">
                                    <span className="text-xs text-muted-foreground">{t('admin.cms.research.altText')}</span>
                                    <Input 
                                      value={img.alt} 
                                      onChange={(e) => handleSectionImageChange(idx, imgIdx, 'alt', e.target.value)} 
                                      className="h-8 bg-background" 
                                      placeholder={t('admin.cms.research.altTextPlaceholder')}
                                    />
                                </div>
                              </div>

                              {/* 삭제 버튼 */}
                              <Button type="button" variant="ghost" size="icon" className="text-destructive h-8 w-8 mb-0.5" aria-label={`${t('admin.cms.research.deleteMedia')} ${imgIdx + 1}`} onClick={() => removeImageFromSection(idx, imgIdx)}>
                                <Trash2 className="w-4 h-4" aria-hidden="true"/>
                              </Button>
                          </div>
                        ))}
                        
                        <Button type="button" variant="outline" size="sm" onClick={() => addImageToSection(idx)} className="w-full">
                          {t('admin.cms.research.addMedia')}
                        </Button>
                      </div>
                    </div>
                  ))}

                  <Button type="button" onClick={addSection} className="w-full py-6 text-lg border-2 border-dashed" variant="outline">
                    <Plus className="mr-2 h-5 w-5" aria-hidden="true" /> {t('admin.cms.research.addSection')}
                  </Button>
                </AccordionContent>
              </AccordionItem>

              {/* 3. 논문 필터링 (기존 유지) */}
              <AccordionItem value="publications">
                <AccordionTrigger>{t('admin.cms.research.publicationFiltering')}</AccordionTrigger>
                <AccordionContent className="space-y-4 pt-2">
                  <div className="border p-4 rounded-md mb-4">
                    <Label className="mb-2 block font-semibold text-base">{t('admin.cms.research.publicationSectionTitle')}</Label>
                    <Input name="related_publications_title" value={content?.related_publications_title || ''} onChange={handleContentChange} />
                  </div>
                  
                  {/* Selector Logic (기존과 동일하게 유지하거나 필요시 간소화) */}
                  <div className="space-y-2">
                    <Label>{t('admin.cms.research.selectPublications')}</Label>
                    <Select onValueChange={(val) => {
                      const newId = parseInt(val);
                      if (content?.related_publication_ids?.includes(newId)) return;
                      setContent(prev => ({ ...prev, related_publication_ids: [...(prev?.related_publication_ids || []), newId] }));
                    }}>
                      <SelectTrigger><SelectValue placeholder={t('admin.cms.research.addPublication')} /></SelectTrigger>
                      <SelectContent>
                        {allPublications.map(pub => (
                           <SelectItem key={pub.id} value={pub.id.toString()}>[{pub.year}] {pub.title.substring(0, 40)}...</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    
                    <div className="mt-2 space-y-1">
                      {content?.related_publication_ids?.map((id: number) => (
                        <div key={id} className="flex justify-between items-center bg-muted px-3 py-2 rounded text-sm">
                           <span>ID: {id}</span>
                            <Button type="button" variant="ghost" size="sm" aria-label={`${t('admin.cms.research.removePublication')} ${id}`} onClick={() => setContent(prev => ({ ...(prev ?? {}), related_publication_ids: (prev?.related_publication_ids || []).filter((pid: number) => pid !== id) }))}>
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                           </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          )}

          <div className="flex justify-end gap-4 pt-6 border-t mt-6">
            <Button type="button" variant="outline" onClick={onBack} className="w-32">
              {t('admin.action.cancel')}
            </Button>
            <Button type="submit" disabled={loading} className="w-32">
              {loading ? t('admin.cms.action.saving') : t('admin.cms.action.save')}
            </Button>
          </div>
          {feedback && (
            <p className="pt-2 text-center" role="status">
              {t(feedback.translationKey)}{feedback.detail ? ` ${feedback.detail}` : ''}
            </p>
          )}
        </form>
        {isFacultyPage && (
          <CmsAssetPickerDialog
            open={facultyImageTarget !== null}
            title={t('admin.cms.faculty.imagePickerTitle')}
            description={t('admin.cms.faculty.imagePickerDescription')}
            browserAriaLabel={t('admin.cms.faculty.imagePickerRegion')}
            assetKind="image"
            onOpenChange={(open) => {
              if (!open) setFacultyImageTarget(null);
            }}
            onSelectAsset={selectFacultyImage}
          />
        )}
      </CardContent>
    </Card>
  );
}
