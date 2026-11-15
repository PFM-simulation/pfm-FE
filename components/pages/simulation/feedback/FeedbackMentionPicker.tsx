'use client';

import { useId, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import type { FeedbackMentionUser } from '@/lib/api/feedbackMentions';
import { useFeedbackMentionSearch } from './useFeedbackMentionSearch';

export function FeedbackMentionPicker({ formId, selected, onChange, disabled = false }: {
  formId: string; selected: FeedbackMentionUser[]; onChange: (users: FeedbackMentionUser[]) => void; disabled?: boolean;
}) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState(0);
  const search = useFeedbackMentionSearch(formId, disabled ? '' : query);
  const candidates = search.users.filter(user => !selected.some(item => item.userId === user.userId));
  const choose = (user: FeedbackMentionUser) => {
    if (disabled || selected.length >= 10) return;
    onChange([...selected, user]); setQuery(''); setHighlighted(0);
  };
  const activeIndex = Math.min(highlighted, candidates.length - 1);
  return <div className="min-w-0 space-y-2">
    <Label htmlFor={id}>유저 태그</Label>
    <p className="text-xs text-slate-500">태그한 사용자의 등록 이메일로 알림을 보냅니다. 최대 10명</p>
    {!!selected.length && <ul aria-label="태그한 사용자" className="flex flex-wrap gap-2">{selected.map(user => <li key={user.userId} className="flex min-w-0 max-w-full items-center gap-1 rounded-lg bg-blue-50 pl-2 text-sm text-blue-900">
      <span className="break-all">@{user.displayName} <span className="text-xs">({user.loginId})</span></span>
      <button type="button" disabled={disabled} aria-label={`${user.displayName} 태그 삭제`} className="min-h-11 min-w-11 rounded-lg focus-visible:ring-2" onClick={() => onChange(selected.filter(item => item.userId !== user.userId))}>×</button>
    </li>)}</ul>}
    <Input id={id} aria-label="태그할 사용자 검색" placeholder="@이름 또는 아이디" maxLength={100} value={query}
      disabled={disabled || selected.length >= 10} role="combobox" aria-autocomplete="list" aria-expanded={!!query.trim() && candidates.length > 0}
      aria-controls={`${id}-results`} aria-activedescendant={activeIndex >= 0 ? `${id}-user-${activeIndex}` : undefined}
      onChange={event => { setQuery(event.target.value); setHighlighted(0); }} onKeyDown={event => {
        if (event.key === 'Escape' && query) { event.preventDefault(); event.stopPropagation(); setQuery(''); }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault(); setHighlighted(index => Math.max(0, Math.min(candidates.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
        }
        if (event.key === 'Enter' && query) { event.preventDefault(); if (candidates[activeIndex]) choose(candidates[activeIndex]); }
      }} />
    {search.loading && <p role="status" className="text-xs">사용자 검색 중…</p>}
    {!!search.error && <ApiErrorNotice error={search.error} compact />}
    {!!query.trim() && !search.loading && !search.error && !candidates.length && <p role="status" className="text-xs text-slate-500">태그할 수 있는 사용자가 없습니다.</p>}
    <ul id={`${id}-results`} role="listbox" aria-label="태그할 사용자" className="max-h-48 overflow-y-auto">{candidates.map((user, index) => <li key={user.userId} role="option" id={`${id}-user-${index}`} aria-selected={index === activeIndex}>
      <button type="button" className={`min-h-11 w-full break-all rounded-md px-3 py-2 text-left text-sm hover:bg-blue-50 focus-visible:ring-2 ${index === activeIndex ? 'bg-blue-50' : ''}`} onClick={() => choose(user)}>{user.displayName} <span className="text-slate-500">@{user.loginId}</span></button>
    </li>)}</ul>
  </div>;
}
