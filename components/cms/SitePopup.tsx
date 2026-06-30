import React, { useState, useEffect } from 'react';
<<<<<<< HEAD:components/SitePopup.tsx
=======
import { listCmsRecords } from '@/lib/api/cms';
>>>>>>> origin/dev:components/cms/SitePopup.tsx
import { SinglePopupDialog } from './SinglePopupDialog'; 
import { listCmsRecords } from '@/lib/api/cms';

interface PopupData {
  id: number;
  title: string;
  content: string;
  image_url: string;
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
