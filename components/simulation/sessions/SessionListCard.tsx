'use client';

import React, { useState, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Plus,
  RotateCcw,
  MessageSquare,
  Search,
  X,
} from 'lucide-react';
import {
  type ChatSessionSummary,
  type DeleteChatSessionResponse,
  type UpdateChatSessionResponse,
} from '@/lib/api/chatSessions';
import { useChatSessions } from './useChatSessions';
import { SessionDeleteDialog, SessionListView } from './SessionListView';

interface SessionListCardProps {
  currentSessionId: string | null;
  onSelect: (sessionId: string) => void;
  onNew: () => void;
  onDeleted?: (
    session: ChatSessionSummary,
    response: DeleteChatSessionResponse,
  ) => void;
  onRenamed?: (
    previous: ChatSessionSummary,
    updated: UpdateChatSessionResponse,
  ) => void;
  actionsDisabled?: boolean;
  refreshKey?: number;
  bare?: boolean;
}

export function SessionListCard({
  currentSessionId,
  onSelect,
  onNew,
  onDeleted,
  onRenamed,
  actionsDisabled = false,
  refreshKey,
  bare = false,
}: SessionListCardProps) {
  const [deleteTarget, setDeleteTarget] = useState<ChatSessionSummary | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const {
    sessions,
    visible,
    total,
    error,
    loading,
    safePage,
    totalPages,
    showPagination,
    hasCommittedSearch,
    searchTerm,
    deletingSessionId,
    renamingSessionId,
    renameError,
    clearRenameError,
    refreshCurrentPage,
    submitSearch,
    updateSearchTerm,
    clearSearch,
    goToPage,
    deleteSession,
    renameSession,
  } = useChatSessions({ refreshKey });

  const handleSubmitSearch = useCallback((event?: React.FormEvent) => {
    event?.preventDefault();
    submitSearch();
  }, [submitSearch]);

  const handleSearchTermChange = useCallback((
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    updateSearchTerm(event.target.value);
  }, [updateSearchTerm]);

  const handleClearSearch = useCallback(() => {
    clearSearch();
  }, [clearSearch]);

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;

    const target = deleteTarget;
    try {
      const response = await deleteSession(target);
      if (response) {
        onDeleted?.(target, response);
      }
    } finally {
      setDeleteTarget(null);
    }
  }, [deleteSession, deleteTarget, onDeleted]);

  const handleStartRename = useCallback((session: ChatSessionSummary) => {
    if (actionsDisabled || deleteTarget || deletingSessionId || renamingSessionId) return;
    setEditingSessionId(session.sessionId);
    setEditingTitle(session.title || '');
    clearRenameError();
  }, [actionsDisabled, clearRenameError, deleteTarget, deletingSessionId, renamingSessionId]);

  const handleCancelRename = useCallback(() => {
    if (renamingSessionId) return;
    setEditingSessionId(null);
    setEditingTitle('');
    clearRenameError();
  }, [clearRenameError, renamingSessionId]);

  const handleSaveRename = useCallback(async (session: ChatSessionSummary) => {
    if (actionsDisabled || deletingSessionId || deleteTarget) return;

    const result = await renameSession(session, editingTitle);
    if (result.skipped || result.updated) {
      setEditingSessionId(null);
      setEditingTitle('');
      clearRenameError();
    }
    if (result.updated) {
      onRenamed?.(session, result.updated);
    }
  }, [
    actionsDisabled,
    clearRenameError,
    deleteTarget,
    deletingSessionId,
    editingTitle,
    onRenamed,
    renameSession,
  ]);

  const actionButtons = (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="icon"
        className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        onClick={refreshCurrentPage}
        disabled={loading || actionsDisabled}
        title="새로고침"
      >
        <RotateCcw className={`h-3.5 w-3.5 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        onClick={onNew}
        disabled={actionsDisabled}
        title="새 채팅"
      >
        <Plus className="h-3.5 w-3.5" />
      </Button>
    </div>
  );

  const deleteDialog = (
    <SessionDeleteDialog
      session={deleteTarget}
      deleting={!!deletingSessionId}
      onOpenChange={(open) => {
        if (!open && !deletingSessionId) setDeleteTarget(null);
      }}
      onConfirm={handleConfirmDelete}
    />
  );

  const searchForm = (
    <form className="relative" onSubmit={handleSubmitSearch}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--pfm-text-muted,#64748b)]" />
      <Input
        value={searchTerm}
        onChange={handleSearchTermChange}
        placeholder="세션 제목 검색"
        className="h-10 rounded-[var(--pfm-radius-control,0.5rem)] border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] pl-9 pr-24 text-[13px] [@media(pointer:coarse)]:h-11"
        aria-label="세션 제목 검색"
      />
      <div className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
        {searchTerm && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            onClick={handleClearSearch}
            title="검색 초기화"
          >
            <X className="h-3 w-3" />
          </Button>
        )}
        <Button
          type="submit"
          variant="ghost"
          size="icon"
          className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
          disabled={loading || actionsDisabled}
          title="검색"
        >
          <Search className="h-3 w-3" />
        </Button>
      </div>
    </form>
  );

  const list = (
    <SessionListView
      sessions={sessions}
      visible={visible}
      total={total}
      error={error}
      loading={loading}
      safePage={safePage}
      totalPages={totalPages}
      showPagination={showPagination}
      hasCommittedSearch={hasCommittedSearch}
      currentSessionId={currentSessionId}
      actionsDisabled={actionsDisabled}
      deleteTarget={deleteTarget}
      editingSessionId={editingSessionId}
      editingTitle={editingTitle}
      deletingSessionId={deletingSessionId}
      renamingSessionId={renamingSessionId}
      renameError={renameError}
      onSelect={onSelect}
      onStartRename={handleStartRename}
      onCancelRename={handleCancelRename}
      onSaveRename={(session) => void handleSaveRename(session)}
      onEditingTitleChange={setEditingTitle}
      onDeleteTargetChange={setDeleteTarget}
      onGoToPage={goToPage}
    />
  );

  if (bare) {
    return (
      <div className="space-y-3 text-[var(--pfm-text,#0f172a)]">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">{searchForm}</div>
          {actionButtons}
        </div>
        {list}
        {deleteDialog}
      </div>
    );
  }

  return (
    <>
      <Card className="overflow-hidden rounded-[var(--pfm-radius-panel,0.75rem)] border-0 bg-[var(--pfm-surface,#fff)] shadow-none">
        <CardHeader className="border-b border-[var(--pfm-border,#e2e8f0)] px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm tracking-tight">
              <MessageSquare className="h-4 w-4" />
              내 세션
            </CardTitle>
            {actionButtons}
          </div>
        </CardHeader>
        <CardContent className="space-y-3 p-4">
          {searchForm}
          {list}
        </CardContent>
      </Card>
      {deleteDialog}
    </>
  );
}
