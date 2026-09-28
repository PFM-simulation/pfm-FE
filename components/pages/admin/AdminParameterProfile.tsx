'use client';

import ReactMarkdown from 'react-markdown';
import { createAdminParameterProfileMarkdown } from './adminParameterProfileDocument';

/** Shared readable presentation for current settings and immutable Job parameter snapshots. */
export function AdminParameterProfile({ value }: { value: unknown }) {
  return (
    <div className="prose prose-sm min-w-0 max-w-none text-foreground [overflow-wrap:anywhere] prose-ul:my-2 prose-li:my-1 prose-code:whitespace-pre-wrap prose-code:before:content-none prose-code:after:content-none">
      <ReactMarkdown>{createAdminParameterProfileMarkdown(value)}</ReactMarkdown>
    </div>
  );
}
