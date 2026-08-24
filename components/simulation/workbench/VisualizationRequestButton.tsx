'use client';

import { Eye, EyeOff } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { VisualizationRequestButtonContent } from './VisualizationRequestButtonContent';

interface VisualizationRequestButtonProps {
  canOpen: boolean;
  canRequest?: boolean;
  disabled?: boolean;
  isPending: boolean;
  title: string;
  onClick: () => void | Promise<void>;
}

/** 시각화 열기 action의 상태, 모양, 접근성 문구를 모든 진입점에서 동일하게 유지한다. */
export function VisualizationRequestButton({
  canOpen,
  canRequest = canOpen,
  disabled = false,
  isPending,
  title,
  onClick,
}: VisualizationRequestButtonProps) {
  const { t } = useOptionalLanguage();
  const isDisabled = disabled || isPending || !canRequest;

  return (
    <Button
      type="button"
      variant={canOpen ? 'default' : 'secondary'}
      size="sm"
      className={`h-9 text-xs [@media(pointer:coarse)]:h-11 ${isDisabled ? 'cursor-not-allowed opacity-60' : ''}`}
      disabled={isDisabled}
      title={disabled || isPending ? t('simulation2.requestPending') : title}
      onClick={() => void onClick()}
    >
      <VisualizationRequestButtonContent
        icon={canOpen
          ? <Eye className="mr-1.5 h-3.5 w-3.5" />
          : <EyeOff className="mr-1.5 h-3.5 w-3.5" />}
        label={t('simulation2.openVisualization')}
        isPending={isPending}
        pendingLabel={t('simulation2.visualization.requestPending')}
      />
    </Button>
  );
}
