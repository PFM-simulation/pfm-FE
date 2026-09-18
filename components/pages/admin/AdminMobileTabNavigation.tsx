'use client';

import { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  ClipboardCheck,
  Database,
  Edit,
  FileImage,
  FileText,
  MessageSquareText,
  Paperclip,
  PanelsTopLeft,
  Shield,
  UserCog,
} from 'lucide-react';

import type { AdminTab } from '@/components/pages/admin/adminUrlState';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface AdminTabItem {
  icon: LucideIcon;
  labelKey: string;
  value: AdminTab;
}

/** Top-level admin destinations share one URL-backed tab contract across layouts. */
export const ADMIN_TAB_ITEMS: readonly AdminTabItem[] = [
  { value: 'overview', labelKey: 'admin.tabs.system', icon: Shield },
  { value: 'account-requests', labelKey: 'admin.tabs.requests', icon: ClipboardCheck },
  { value: 'users', labelKey: 'admin.tabs.users', icon: UserCog },
  { value: 'simulations', labelKey: 'admin.tabs.simulations', icon: Database },
  { value: 'cms-posts', labelKey: 'admin.tabs.cmsPosts', icon: Edit },
  { value: 'cms-content', labelKey: 'admin.tabs.cmsContent', icon: FileText },
  { value: 'publication-popups', labelKey: 'admin.tabs.publicationPopups', icon: FileImage },
  { value: 'cms-assets', labelKey: 'admin.tabs.cmsAssets', icon: Paperclip },
  { value: 'feedback-sheets', labelKey: 'admin.tabs.feedbackSheets', icon: MessageSquareText },
];

export function getAdminTabLabel(
  tab: AdminTab,
  translate: (key: string) => string,
): string {
  const item = ADMIN_TAB_ITEMS.find((candidate) => candidate.value === tab);
  return translate(item?.labelKey ?? 'admin.title');
}

/**
 * Phone navigation stays outside the content flow and opens an explicit chooser.
 * The tab values remain controlled by the parent URL state.
 */
export function AdminMobileTabNavigation({
  activeTab,
  onSelectTab,
  translate,
}: {
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  translate: (key: string) => string;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="h-9 w-9 md:hidden"
        aria-label={translate('admin.navigation.open')}
        onClick={() => setIsOpen(true)}
      >
        <PanelsTopLeft aria-hidden="true" className="h-4 w-4" />
      </Button>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-sm gap-3 p-3 md:hidden">
        <DialogHeader>
          <DialogTitle>{translate('admin.title')}</DialogTitle>
          <DialogDescription>{translate('admin.navigation.description')}</DialogDescription>
        </DialogHeader>
        <div
          role="group"
          aria-label={translate('admin.title')}
          className="grid h-auto w-full grid-cols-3 gap-1 rounded-xl p-1"
        >
          {ADMIN_TAB_ITEMS.map(({ icon: Icon, labelKey, value }) => {
            const label = translate(labelKey);

            return (
              <Button
                key={value}
                type="button"
                variant={activeTab === value ? 'secondary' : 'ghost'}
                aria-pressed={activeTab === value}
                value={value}
                aria-label={label}
                className="h-16 min-w-0 flex-col gap-0.5 px-1 text-[10px] leading-tight"
                onClick={() => {
                  onSelectTab(value);
                  setIsOpen(false);
                }}
              >
                <Icon aria-hidden="true" className="h-4 w-4" />
                <span className="max-w-full truncate">{label}</span>
              </Button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
