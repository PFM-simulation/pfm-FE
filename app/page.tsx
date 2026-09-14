import { HomePage } from '@/components/pages/public/HomePage';

export default function Home() {
  return (
    <>
      <link
        rel="preload"
        href="/images/bg1-poster.webp"
        as="image"
        type="image/webp"
        fetchPriority="high"
      />
      <HomePage />
    </>
  );
}
