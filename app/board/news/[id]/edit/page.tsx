import { EditNoticePage } from '@/components/pages/board/EditNoticePage';
import { CmsAdminRouteGuard } from '@/components/pages/board/CmsAdminRouteGuard';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EditNotice({ params }: PageProps) {
  const { id } = await params;
  const returnTo = `/board/news/${id}/edit`;

  return (
    <CmsAdminRouteGuard returnTo={returnTo} safeHref="/board/news">
      <EditNoticePage id={id} />
    </CmsAdminRouteGuard>
  );
}
