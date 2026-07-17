import { EditGalleryPage } from '@/components/pages/board/EditGalleryPage';
import { CmsAdminRouteGuard } from '@/components/pages/board/CmsAdminRouteGuard';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EditGallery({ params }: PageProps) {
  const { id } = await params;
  const returnTo = `/board/gallery/${id}/edit`;

  return (
    <CmsAdminRouteGuard returnTo={returnTo} safeHref="/board/gallery">
      <EditGalleryPage id={id} />
    </CmsAdminRouteGuard>
  );
}
