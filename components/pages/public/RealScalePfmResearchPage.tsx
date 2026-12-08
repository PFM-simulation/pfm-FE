import React from 'react';
import { ResearchPageTemplate, ResearchPageContent } from '@/components/public-site/ResearchPageTemplate';

const defaultContent: Partial<ResearchPageContent> = {
  title: 'Real Scale PFM Research',
  subtitle: 'High-strength, lightweight materials for automotive and aerospace applications.',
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
