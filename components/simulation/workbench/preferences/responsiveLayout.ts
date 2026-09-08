export const MOBILE_WORKBENCH_MEDIA_QUERY = '(max-width: 767px), (max-width: 932px) and (max-height: 536px) and (orientation: landscape)';

export type ResponsiveLayout = 'small-mobile' | 'mobile' | 'large-mobile' | 'tablet' | 'compact' | 'desktop';

/** Density and navigation are separate: short laptops need compact chrome, not phone navigation. */
export function getResponsiveLayout(width: number, height: number): ResponsiveLayout {
  if (width <= 360) return 'small-mobile';
  if (width <= 480) return 'mobile';
  if (width < 768 || (width <= 932 && height <= 536)) return 'large-mobile';
  if (width < 1024) return 'tablet';
  if (width <= 1366 && height <= 800) return 'compact';
  return 'desktop';
}
