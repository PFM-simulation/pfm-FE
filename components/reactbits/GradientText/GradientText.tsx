import type { ReactNode } from 'react';
import { useMemo, useRef } from 'react';

import { useApplyCssVariables } from '@/hooks/useCssVariables';
import styles from './GradientText.module.css';

interface GradientTextProps {
  children: ReactNode;
  className?: string;
  colors?: string[];
  animationSpeed?: number;
  showBorder?: boolean;
}

export default function GradientText({
  children,
  className = '',
  colors = ['#ffaa40', '#9c40ff', '#ffaa40'],
  animationSpeed = 8,
  showBorder = false
}: GradientTextProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const gradientVariables = useMemo(() => ({
    '--gradient-text-image': `linear-gradient(to right, ${colors.join(', ')})`,
    '--gradient-text-duration': `${animationSpeed}s`
  }), [animationSpeed, colors]);

  useApplyCssVariables(rootRef, gradientVariables);

  return (
    <div
      ref={rootRef}
      className={`relative mx-auto flex max-w-fit flex-row items-center justify-center rounded-[1.25rem] font-medium backdrop-blur transition-shadow duration-500 overflow-hidden cursor-pointer ${className}`}
    >
      {showBorder && (
        <div
          className={`absolute inset-0 bg-cover z-0 pointer-events-none animate-gradient ${styles.gradientSurface}`}
        >
          <div
            className={`absolute inset-0 bg-black rounded-[1.25rem] z-[-1] ${styles.borderMask}`}
          ></div>
        </div>
      )}
      <div
        className={`inline-block relative z-2 text-transparent bg-cover animate-gradient ${styles.text}`}
      >
        {children}
      </div>
    </div>
  );
}

// tailwind.config.js
// module.exports = {
//   theme: {
//     extend: {
//       keyframes: {
//         gradient: {
//           '0%': { backgroundPosition: '0% 50%' },
//           '50%': { backgroundPosition: '100% 50%' },
//           '100%': { backgroundPosition: '0% 50%' },
//         },
//       },
//       animation: {
//         gradient: 'gradient 8s linear infinite'
//       },
//     },
//   },
//   plugins: [],
// };
