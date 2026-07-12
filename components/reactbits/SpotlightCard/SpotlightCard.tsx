import { useRef } from 'react';
import type { MouseEventHandler, PropsWithChildren } from 'react';

import { useApplyCssVariables } from '@/hooks/useCssVariables';
import styles from './SpotlightCard.module.css';

interface SpotlightCardProps extends PropsWithChildren {
  className?: string;
  spotlightColor?: `rgba(${number}, ${number}, ${number}, ${number})`;
}

const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className = '',
  spotlightColor = 'rgba(255, 255, 255, 0.25)'
}) => {
  const divRef = useRef<HTMLDivElement>(null);
  const isFocusedRef = useRef<boolean>(false);

  useApplyCssVariables(divRef, { '--spotlight-color': spotlightColor });

  const setSpotlightOpacity = (opacity: number) => {
    divRef.current?.style.setProperty('--spotlight-opacity', String(opacity));
  };

  const handleMouseMove: MouseEventHandler<HTMLDivElement> = e => {
    if (!divRef.current || isFocusedRef.current) return;

    const rect = divRef.current.getBoundingClientRect();
    divRef.current.style.setProperty('--spotlight-x', `${e.clientX - rect.left}px`);
    divRef.current.style.setProperty('--spotlight-y', `${e.clientY - rect.top}px`);
  };

  const handleFocus = () => {
    isFocusedRef.current = true;
    setSpotlightOpacity(0.6);
  };

  const handleBlur = () => {
    isFocusedRef.current = false;
    setSpotlightOpacity(0);
  };

  const handleMouseEnter = () => {
    setSpotlightOpacity(0.6);
  };

  const handleMouseLeave = () => {
    setSpotlightOpacity(0);
  };

  return (
    <div
      ref={divRef}
      onMouseMove={handleMouseMove}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`relative rounded-3xl border border-neutral-800 bg-neutral-900 overflow-hidden p-8 ${className}`}
    >
      <div
        className={`pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 ease-in-out ${styles.spotlight}`}
      />
      {children}
    </div>
  );
};

export default SpotlightCard;
