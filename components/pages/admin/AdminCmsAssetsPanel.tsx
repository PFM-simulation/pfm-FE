'use client';

import { CmsAssetBrowser } from '@/components/pages/cms/CmsAssetBrowser';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function AdminCmsAssetsPanel() {
  const { t } = useLanguage();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('admin.cms.assets.managementTitle')}</CardTitle>
        <CardDescription>{t('admin.cms.assets.managementDescription')}</CardDescription>
      </CardHeader>
      <CardContent>
        <CmsAssetBrowser mode="manage" />
      </CardContent>
    </Card>
  );
}
