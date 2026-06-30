import React, { useState, useEffect } from 'react';
import { listCmsRecords } from '@/lib/api/cms';
import { SinglePopupDialog } from './SinglePopupDialog'; 

interface PopupData {
  id: number;
  title: string;
  content: string;
  image_url?: string | null;
  image_asset_id?: number | string | null;
  link_url: string;
  styles: { 
    popupSize: 'sm' | 'md' | 'lg';
    imageSize: 'full' | 'contain';
    textSize: 'sm' | 'base' | 'lg';
  };
}

export function SitePopup() {
  const [activePopups, setActivePopups] = useState<PopupData[]>([]);

  useEffect(() => {
    const fetchAllActivePopups = async () => {
      const data = await listCmsRecords<PopupData>('popups', { active: true, page: 1, size: 20 });
      setActivePopups(data.items);
    };
    fetchAllActivePopups();
  }, []); 

  return (
    <>
      {/* --- ⬇️ 겹침 문제 해결: .map() 대신 첫 번째 항목만 렌더링 ⬇️ --- */}
      {activePopups.length > 0 && (
        <SinglePopupDialog key={activePopups[0].id} popup={activePopups[0]} />
      )}
      {/* --- ⬆️ 수정 완료 ⬆️ --- */}
    </>
  );
}
