'use client';

import type { ReactNode } from 'react';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { cn } from '@/lib/utils';

export type MobileExpandableListItemDensity = 'compact' | 'standard';
export type MobileExpandableListItemDetailsPresentation = 'attached-card' | 'inline';

export interface MobileExpandableListItemProps {
  children?: ReactNode;
  density?: MobileExpandableListItemDensity;
  detailsPresentation?: MobileExpandableListItemDetailsPresentation;
  details: ReactNode;
  itemValue: string;
  summary: ReactNode;
  triggerLabel: string;
  onMoreClick?: () => void;
}

/**
 * Presents an information-dense list item as a compact mobile summary with an
 * explicit disclosure control. Data loading and item actions remain with the
 * owning feature component.
 */
export function MobileExpandableListItem({
  children,
  density = 'standard',
  detailsPresentation = 'inline',
  details,
  itemValue,
  summary,
  triggerLabel,
  onMoreClick,
}: MobileExpandableListItemProps) {
  const isCompact = density === 'compact';
  const hasAttachedDetailsCard = isCompact && detailsPresentation === 'attached-card';

  return (
    <Accordion
      type="multiple"
      data-mobile-list-density={density}
      className={isCompact
        ? 'rounded-none border-0 bg-transparent shadow-none'
        : 'rounded-md border bg-background'}
    >
      <AccordionItem
        value={itemValue}
        data-mobile-list-item-divider={isCompact || undefined}
        className={isCompact
          ? 'border-b data-[state=open]:border-b-0'
          : 'border-0'}
      >
        <div className={cn(
          'flex min-w-0 items-center gap-2 px-3 py-2',
          isCompact && 'gap-1.5 px-2.5 py-1.5 text-sm leading-4',
        )}>
          <div className="min-w-0 flex-1">{summary}</div>
          <AccordionTrigger
            aria-label={triggerLabel}
            className={cn(
              'shrink-0 justify-center border !p-0',
              isCompact
                ? 'h-9 w-9 rounded-sm [&>svg]:h-3.5 [&>svg]:w-3.5'
                : 'h-11 w-11 rounded-md',
              'hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            )}
            onClick={onMoreClick}
          >
            <span className="sr-only">{triggerLabel}</span>
          </AccordionTrigger>
        </div>
        <AccordionContent className={cn(
          'border-t px-3 pt-3',
          isCompact && 'px-2.5 pt-2',
          hasAttachedDetailsCard && '!border-0 !p-0',
        )}>
          <div className={cn(
            'space-y-3',
            isCompact && [
              'space-y-2 text-[13px] leading-4',
              '[&_dl]:!gap-2 [&_dl]:!text-[13px] [&_dt]:!text-[11px] [&_dd]:!mt-0.5',
              '[&_button[data-ui-size=icon]]:!h-9 [&_button[data-ui-size=icon]]:!w-9',
              '[&_button[data-ui-size=icon]_svg]:!h-3.5 [&_button[data-ui-size=icon]_svg]:!w-3.5',
            ],
            hasAttachedDetailsCard && 'rounded-b-md border border-t bg-muted/30 px-2.5 py-2.5 shadow-sm',
          )}
          data-mobile-list-details-presentation={hasAttachedDetailsCard ? 'attached-card' : 'inline'}
          >
            <div>
              {details}
            </div>
            {children && (
              <div className={cn(
                isCompact && [
                  '[&_.border-t]:!pt-2',
                  '[&_button[data-ui-size=icon]]:!h-9 [&_button[data-ui-size=icon]]:!w-9',
                  '[&_button[data-ui-size=icon]_svg]:!h-3.5 [&_button[data-ui-size=icon]_svg]:!w-3.5',
                ],
              )}>
                {children}
              </div>
            )}
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
