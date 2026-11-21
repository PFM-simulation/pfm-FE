'use client';

import { useId, type ReactNode } from 'react';
import { ChevronUp, Loader2, Play, ServerCog, Square } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import styles from './WorkbenchRunControls.module.css';

interface WorkbenchRunControlsProps {
  canRun: boolean;
  runReason: string;
  isStarting: boolean;
  isExecutionActive?: boolean;
  canStop: boolean;
  stopDisabled: boolean;
  isStopping: boolean;
  stopTitle: string;
  onRun: (mode: 'automatic' | 'manual-mpi') => void;
  onStop: () => void;
  mobileLogControl?: ReactNode;
  preparationControl?: ReactNode;
  checkpointControl?: ReactNode;
}

export function WorkbenchRunControls({
  canRun,
  runReason,
  isStarting,
  isExecutionActive = false,
  canStop,
  stopDisabled,
  isStopping,
  stopTitle,
  onRun,
  onStop,
  mobileLogControl,
  preparationControl,
  checkpointControl,
}: WorkbenchRunControlsProps) {
  const { t } = useOptionalLanguage();
  const reasonId = useId();

  return (
    <div className={styles.footer} data-workbench-run-controls="true">
      <p id={reasonId} className={styles.reason} data-ready={canRun} role="status">
        {runReason}
      </p>
      <div className={styles.actions}>
        {mobileLogControl}
        {preparationControl}
        {checkpointControl}
        {canStop && (
          <Button
            type="button"
            variant="outline"
            className={`${styles.actionButton} ${styles.stopButton}`}
            disabled={stopDisabled}
            onClick={onStop}
            title={stopTitle}
            aria-label={t('simulation2.resultWorkspace.stop')}
          >
            {isStopping ? (
              <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <Square className="fill-current" aria-hidden="true" />
            )}
            <span className={styles.actionLabel}>{t('simulation2.resultWorkspace.stop')}</span>
          </Button>
        )}
        {!isStarting && !isExecutionActive && <div className={styles.runGroup}>
          <Button
            type="button"
            className={`${styles.actionButton} ${styles.runButton}`}
            disabled={isStarting || !canRun}
            aria-describedby={!canRun ? reasonId : undefined}
            aria-label={t('simulation2.toolbar.start')}
            onClick={() => onRun('automatic')}
            title={t('simulation2.runMode.automatic')}
          >
            {isStarting ? (
              <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <Play aria-hidden="true" />
            )}
            <span className={styles.actionLabel}>{t('simulation2.toolbar.start')}</span>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon"
                className={`${styles.actionButton} ${styles.runMenuButton}`}
                disabled={isStarting || !canRun}
                aria-describedby={!canRun ? reasonId : undefined}
                aria-label={t('simulation2.runMode.openMenu')}
              >
                <ChevronUp aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-64 max-w-[calc(100vw-16px)]">
              <DropdownMenuItem className="min-h-11 gap-2" onSelect={() => onRun('automatic')}>
                <Play className="h-4 w-4" aria-hidden="true" />
                {t('simulation2.runMode.automatic')}
              </DropdownMenuItem>
              <DropdownMenuItem className="min-h-11 gap-2" onSelect={() => onRun('manual-mpi')}>
                <ServerCog className="h-4 w-4" aria-hidden="true" />
                {t('simulation2.runMode.manualMpi')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>}
      </div>
    </div>
  );
}
