import {
  MobileExpandableListItem,
  type MobileExpandableListItemProps,
} from '@/components/common/MobileExpandableListItem';

export type AdminMobileListItemProps = Omit<
  MobileExpandableListItemProps,
  'density' | 'detailsPresentation'
>;

/**
 * Applies the administrator mobile density without changing each feature's
 * data, selection, or mutation ownership.
 */
export function AdminMobileListItem(props: AdminMobileListItemProps) {
  return (
    <MobileExpandableListItem
      {...props}
      density="compact"
      detailsPresentation="attached-card"
    />
  );
}
