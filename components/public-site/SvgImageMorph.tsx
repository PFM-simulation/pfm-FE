import styles from './public-site/SvgImageMorph/SvgImageMorph.module.css';

interface SvgImageMorphProps {
  imageUrls: string[];
  // '배우'가 GSAP?�로 ?��?지�?찾을 ???�도�??�래???�름??받습?�다.
  imageClassName?: string;
}

// ⬇️ GSAP, ?? 로직??모두 ?�거???�수 UI 컴포?�트 ⬇️
export function SvgImageMorph({ imageUrls, imageClassName = "morph-image" }: SvgImageMorphProps) {
  if (imageUrls.length === 0) return null;

  return (
    <svg className="absolute inset-0 w-full h-full" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">
      <defs>
        <filter id="displacement-filter">
          <feTurbulence 
            type="fractalNoise" 
            baseFrequency="0.01 0.03" 
            numOctaves="2" 
            result="noise" 
          />
          <feDisplacementMap 
            in="SourceGraphic" 
            in2="noise" 
            scale="0" // GSAP???�어
            xChannelSelector="R" 
            yChannelSelector="G" 
          />
        </filter>
      </defs>

      {imageUrls.map((url, index) => (
        <image
          key={url + index}
          href={url}
          x="0"
          y="0"
          width="100%"
          height="100%"
          className={`${imageClassName} ${styles.morphImage}`}
        />
      ))}
    </svg>
  );
}
