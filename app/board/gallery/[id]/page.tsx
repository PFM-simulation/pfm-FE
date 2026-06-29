import { GalleryDetailPage } from '@/components/pages/board/GalleryDetailPage';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function GalleryDetail({ params }: PageProps) {
  const { id } = await params;

  return <GalleryDetailPage id={id} />;
}
