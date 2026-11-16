'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, FileText, Loader2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';

import { CmsImage } from '@/components/cms/CmsImage';
import { CmsDraftConflictAlert } from '@/components/pages/cms/CmsDraftConflictAlert';
import { CmsEditorLoadError } from '@/components/pages/cms/CmsEditorLoadError';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { invalidateCmsRecordFamily, useCmsRecordQuery } from '@/hooks/useCmsQueries';
import { useServerDraftReconciliation } from '@/hooks/useServerDraftReconciliation';
import { createCmsRecord, updateCmsRecord, uploadCmsAsset } from '@/lib/api/cms';
import {
  type CmsPublicationPopupData,
  isCmsPublicationPopupActive,
  normalizeCmsPopupLinkUrl,
} from '@/lib/cmsPublicationPopups';
import { getCmsMediaUrl, getErrorMessage, parseCmsAssetId } from '@/lib/cmsUtils';
import { createPdfFirstPageImage } from '@/lib/pdfFirstPageImage';

interface EditPopupPageProps {
  popupId?: number;
  onBack: () => void;
}

interface PopupFormData {
  title: string;
  linkUrl: string;
  isActive: boolean;
}

interface PreparedPopupPreview {
  imageFile: File;
  objectUrl: string;
  sourcePdfName: string;
}

interface PopupEditorDraft {
  formData: PopupFormData;
  existingImageAssetId: number | null;
  existingImageUrl: string;
  preparedImageFileName: string | null;
}

const EMPTY_FORM_DATA: PopupFormData = {
  title: '',
  linkUrl: '',
  isActive: false,
};

/** Converts an uploaded PDF cover and persists only its first-page image reference. */
export function EditPopupPage({ popupId, onBack }: EditPopupPageProps) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const popupQuery = useCmsRecordQuery<CmsPublicationPopupData>('popups', popupId, !!popupId);
  const pdfPreparationGenerationRef = useRef(0);
  const [formData, setFormData] = useState<PopupFormData>(EMPTY_FORM_DATA);
  const [existingImageAssetId, setExistingImageAssetId] = useState<number | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState('');
  const [preparedPreview, setPreparedPreview] = useState<PreparedPopupPreview | null>(null);
  const [isPreparingPdf, setIsPreparingPdf] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  useEffect(() => {
    const objectUrl = preparedPreview?.objectUrl;
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [preparedPreview?.objectUrl]);

  useEffect(() => () => {
    pdfPreparationGenerationRef.current += 1;
  }, []);

  const draft: PopupEditorDraft = {
    formData,
    existingImageAssetId,
    existingImageUrl,
    preparedImageFileName: preparedPreview?.imageFile.name ?? null,
  };

  const { hasConflict, reloadServerDraft } = useServerDraftReconciliation({
    scopeKey: `popups:${popupId ?? 'new'}`,
    snapshot: popupId ? popupQuery.data : undefined,
    draft,
    toDraft: (data): PopupEditorDraft => ({
      formData: {
        title: typeof data.title === 'string' ? data.title : '',
        linkUrl: typeof data.link_url === 'string' ? data.link_url : '',
        isActive: isCmsPublicationPopupActive(data.is_active),
      },
      existingImageAssetId: parseCmsAssetId(data.image_asset_id),
      existingImageUrl: getCmsMediaUrl(data, 'image_url', 'image_asset_id'),
      preparedImageFileName: null,
    }),
    applyDraft: (nextDraft) => {
      setFormData(nextDraft.formData);
      setExistingImageAssetId(nextDraft.existingImageAssetId);
      setExistingImageUrl(nextDraft.existingImageUrl);
      setPreparedPreview(null);
    },
  });

  const handlePdfSelection = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const pdfFile = event.target.files?.[0];
    event.target.value = '';
    if (!pdfFile) return;

    const generation = pdfPreparationGenerationRef.current + 1;
    pdfPreparationGenerationRef.current = generation;
    setIsPreparingPdf(true);
    setMessage('');

    try {
      const imageFile = await createPdfFirstPageImage(pdfFile);
      if (pdfPreparationGenerationRef.current !== generation) return;

      setPreparedPreview({
        imageFile,
        objectUrl: URL.createObjectURL(imageFile),
        sourcePdfName: pdfFile.name,
      });
      setMessage(t('admin.cms.popups.pdfPrepared'));
    } catch (error: unknown) {
      if (pdfPreparationGenerationRef.current === generation) {
        setMessage(getErrorMessage(error, t('admin.cms.popups.pdfPrepareError')));
      }
    } finally {
      if (pdfPreparationGenerationRef.current === generation) {
        setIsPreparingPdf(false);
      }
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isPreparingPdf || isSaving) return;

    const title = formData.title.trim();
    const linkUrl = normalizeCmsPopupLinkUrl(formData.linkUrl);
    if (!title) {
      setMessage(t('admin.cms.popups.titleRequired'));
      return;
    }
    if (!linkUrl) {
      setMessage(t('admin.cms.popups.linkRequired'));
      return;
    }
    if (!preparedPreview && !existingImageAssetId) {
      setMessage(t('admin.cms.popups.pdfRequired'));
      return;
    }

    setIsSaving(true);
    setMessage('');
    let saveSucceeded = false;

    try {
      let imageAssetId = existingImageAssetId;
      if (preparedPreview) {
        const uploadedPreview = await uploadCmsAsset(preparedPreview.imageFile, {
          sourceRelativePath: `popup-previews/${preparedPreview.imageFile.name}`,
          contentType: preparedPreview.imageFile.type,
        });
        imageAssetId = uploadedPreview.assetId;
      }

      if (!imageAssetId) {
        throw new Error(t('admin.cms.popups.pdfRequired'));
      }

      const requestData: CmsPublicationPopupData = {
        title,
        link_url: linkUrl,
        image_asset_id: imageAssetId,
        is_active: formData.isActive,
      };

      if (popupId) {
        await updateCmsRecord<CmsPublicationPopupData>('popups', popupId, requestData);
        setMessage(t('admin.cms.popups.updateSuccess'));
      } else {
        await createCmsRecord<CmsPublicationPopupData>('popups', requestData);
        setMessage(t('admin.cms.popups.createSuccess'));
      }

      await invalidateCmsRecordFamily(queryClient, 'popups');
      saveSucceeded = true;
      window.setTimeout(onBack, 1000);
    } catch (error: unknown) {
      setMessage(getErrorMessage(error));
    } finally {
      if (!saveSucceeded) setIsSaving(false);
    }
  };

  if (popupQuery.isLoading) {
    return <p className="p-8 text-center">{t('common.loading')}</p>;
  }

  if (popupId && popupQuery.isError) {
    return (
      <CmsEditorLoadError
        error={popupQuery.error}
        onRetry={() => void popupQuery.refetch()}
        onBack={onBack}
      />
    );
  }

  const previewImageUrl = preparedPreview?.objectUrl || existingImageUrl;
  const normalizedPreviewLinkUrl = normalizeCmsPopupLinkUrl(formData.linkUrl);

  return (
    <div>
      <Card>
        <CardHeader>
          <CardTitle>
            {popupId ? t('admin.cms.popups.editTitle') : t('admin.cms.popups.createTitle')}
          </CardTitle>
          <CardDescription>{t('admin.cms.popups.editorDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <CmsDraftConflictAlert hasConflict={hasConflict} onReload={reloadServerDraft} />

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="popup-title">{t('admin.cms.popups.titleLabel')}</Label>
              <Input
                id="popup-title"
                value={formData.title}
                onChange={(event) => setFormData(previous => ({
                  ...previous,
                  title: event.target.value,
                }))}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="popup-link-url">{t('admin.cms.popups.linkLabel')}</Label>
              <Input
                id="popup-link-url"
                type="url"
                value={formData.linkUrl}
                onChange={(event) => setFormData(previous => ({
                  ...previous,
                  linkUrl: event.target.value,
                }))}
                placeholder="https://..."
                required
              />
            </div>

            <div className="space-y-3 rounded-md border p-4">
              <div className="space-y-1">
                <Label htmlFor="popup-pdf">{t('admin.cms.popups.pdfLabel')}</Label>
                <p className="text-sm text-muted-foreground">{t('admin.cms.popups.pdfHelp')}</p>
              </div>
              <Input
                id="popup-pdf"
                type="file"
                accept=".pdf,application/pdf"
                disabled={isPreparingPdf || isSaving}
                onChange={(event) => { void handlePdfSelection(event); }}
              />

              {isPreparingPdf && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  {t('admin.cms.popups.preparingPdf')}
                </p>
              )}

              {preparedPreview && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  {preparedPreview.sourcePdfName}
                </p>
              )}

              {previewImageUrl && (
                <div className="flex justify-center rounded-md border bg-muted/20 p-3">
                  <CmsImage
                    src={previewImageUrl}
                    alt={`${formData.title || t('admin.cms.popups.untitled')} ${t('home.publicationPopup.firstPage')}`}
                    width={1200}
                    height={1697}
                    sizes="(min-width: 640px) 400px, calc(100vw - 48px)"
                    className="max-h-[560px] w-auto max-w-full object-contain"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center space-x-2 pt-2">
              <Checkbox
                id="popup-is-active"
                checked={formData.isActive}
                onCheckedChange={(checked) => setFormData(previous => ({
                  ...previous,
                  isActive: checked === true,
                }))}
              />
              <Label htmlFor="popup-is-active">{t('admin.cms.popups.activeLabel')}</Label>
            </div>

            <div className="flex justify-end gap-2 border-t pt-4">
              <Button type="button" variant="outline" onClick={onBack}>
                {t('admin.cms.action.backToList')}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={!previewImageUrl || !normalizedPreviewLinkUrl}
                onClick={() => setIsPreviewOpen(true)}
              >
                {t('admin.cms.popups.preview')}
              </Button>
              <Button type="submit" disabled={isPreparingPdf || isSaving}>
                {isSaving ? t('admin.cms.action.saving') : t('admin.cms.action.save')}
              </Button>
            </div>

            {message && <p className="text-center text-sm" role="status">{message}</p>}
          </form>
        </CardContent>
      </Card>

      <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md overflow-y-auto p-4 sm:max-w-lg lg:left-5 lg:top-5 lg:grid lg:max-h-[calc(100vh-2.5rem)] lg:w-[240px] lg:max-w-[calc(100vw-2.5rem)] lg:translate-x-0 lg:translate-y-0 lg:grid-rows-[auto_minmax(0,1fr)_auto] lg:gap-2 lg:overflow-hidden lg:p-3 lg:shadow-none">
          <DialogHeader className="space-y-1 pr-5">
            <DialogTitle className="text-sm leading-snug">
              {formData.title || t('admin.cms.popups.untitled')}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {t('admin.cms.popups.previewDescription')}
            </DialogDescription>
          </DialogHeader>

          {previewImageUrl && normalizedPreviewLinkUrl && (
            <a
              href={normalizedPreviewLinkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-0 items-center justify-center overflow-hidden rounded-md border bg-white"
            >
              <CmsImage
                src={previewImageUrl}
                alt={`${formData.title || t('admin.cms.popups.untitled')} ${t('home.publicationPopup.firstPage')}`}
                width={1200}
                height={1697}
                sizes="min(33vh, 400px)"
                className="max-h-[46vh] w-auto max-w-full object-contain"
              />
            </a>
          )}

          <DialogFooter>
            <Button asChild size="sm" className="h-7 w-full px-2 text-xs">
              <a
                href={normalizedPreviewLinkUrl ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('home.publicationPopup.openLink')}
                <ExternalLink aria-hidden="true" />
              </a>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
