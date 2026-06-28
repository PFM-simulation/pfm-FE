import Image from 'next/image';

interface CmsImageProps {
  src: string;
  alt: string;
  className?: string;
  fill?: boolean;
  sizes?: string;
  width?: number;
  height?: number;
}

export function CmsImage({
  src,
  alt,
  className,
  fill = false,
  sizes = '(min-width: 1024px) 33vw, 100vw',
  width = 800,
  height = 600,
}: CmsImageProps) {
  if (fill) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        className={className}
        unoptimized
      />
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={width}
      height={height}
      className={className}
      unoptimized
    />
  );
}
