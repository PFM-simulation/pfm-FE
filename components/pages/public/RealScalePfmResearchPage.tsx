import React from 'react';
import { ResearchPageTemplate, ResearchPageContent } from '@/components/public-site/ResearchPageTemplate';

const defaultContent: Partial<ResearchPageContent> = {
  title: 'Real Scale PFM Research',
  subtitle: 'Pioneering the future of high-strength, lightweight Real Scale PFM for automotive and aerospace applications.',
  representative_media: { url: '', type: 'image' },
  research_sections: [],
  related_publications_title: 'Key Publications',
  related_publication_ids: [],
};

export function RealScalePfmResearchPage() {
  return (
    <ResearchPageTemplate
      pageKey="research-casting"
      defaultContent={defaultContent}
    />
  );
}
