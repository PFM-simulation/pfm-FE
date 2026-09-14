/** Keep the legacy CMS content key separate from the current public PFM route. */
export function resolveIntroductionResearchLink(link: string): string {
  return link.trim().replace(/^\/research\/casting\/?(?=[?#]|$)/, '/research/pfm');
}
