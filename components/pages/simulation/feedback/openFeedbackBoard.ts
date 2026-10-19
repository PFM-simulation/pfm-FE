import { MOBILE_WORKBENCH_MEDIA_QUERY } from '@/components/simulation/workbench/preferences/responsiveLayout';

const FEEDBACK_BOARD_PATH = '/simulation2/feedback-sheet';
const FEEDBACK_POPUP_FEATURES = 'popup=yes,width=1100,height=800,resizable=yes,scrollbars=yes';

/** Keep the workspace in place on PC while preserving the mobile route flow. */
export function openFeedbackBoard(navigate: (path: string) => void): void {
  const isMobile = typeof window.matchMedia === 'function'
    ? window.matchMedia(MOBILE_WORKBENCH_MEDIA_QUERY).matches
    : window.innerWidth < 768;

  if (isMobile) {
    navigate(FEEDBACK_BOARD_PATH);
    return;
  }

  const popup = window.open(FEEDBACK_BOARD_PATH, '_blank', FEEDBACK_POPUP_FEATURES);
  if (!popup) {
    navigate(FEEDBACK_BOARD_PATH);
    return;
  }
  popup.opener = null;
}
