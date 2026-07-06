'use client';

import { CmsAssetBrowser } from '@/components/pages/cms/CmsAssetBrowser';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function AdminCmsAssetsPanel() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>CMS 자산 관리</CardTitle>
        <CardDescription>
          CMS 백엔드에 저장된 파일 자산을 폴더 방식으로 탐색하고 미리보기합니다.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <CmsAssetBrowser mode="manage" />
      </CardContent>
    </Card>
  );
}
