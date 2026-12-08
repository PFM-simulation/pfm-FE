'use client';

import { ChevronDown, Download } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import type { SidebarDownloadController } from './useSidebarDownload';
import styles from './SidebarDownloadDialog.module.css';

export function SidebarDownloadDialog({ controller, contextLabel }: { controller: SidebarDownloadController; contextLabel: string }) {
  return <Dialog open={controller.open} onOpenChange={open => { if (!open) controller.close(); }}>
    <DialogContent className={styles.dialog}>
      <div className={styles.heading}>
        <DialogTitle>시각화 데이터 다운로드</DialogTitle>
        <DialogDescription className={styles.context}>{contextLabel}</DialogDescription>
      </div>
      <div className={styles.body}>
        <div className={styles.filePicker}>
          <div className={styles.fileHeading}>
            <span>다운로드할 파일</span>
            <button type="button" className={styles.selectAll} onClick={controller.toggleAll} disabled={controller.status === 'downloading' || !controller.sources.some(source => !source.unavailableReason)}>
              {controller.allSelected ? '전체 해제' : '전체 선택'}
            </button>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className={styles.fileTrigger} aria-label="다운로드할 파일" disabled={controller.status === 'downloading' || !controller.sources.length}>
                <span>{controller.selectionLabel}</span><ChevronDown size={16} aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" collisionPadding={8} className={styles.fileMenu}
              container={typeof document !== 'undefined' && document.fullscreenElement instanceof HTMLElement ? document.fullscreenElement : undefined}>
              {controller.sources.map(source => <DropdownMenuCheckboxItem key={source.id} className={styles.fileOption}
                disabled={!!source.unavailableReason}
                checked={controller.selectedIds.includes(source.id)} onCheckedChange={() => controller.toggleSource(source.id)} onSelect={event => event.preventDefault()}>
                <span>{source.label}{source.unavailableReason && <small className="block">선택 불가: {source.unavailableReason}</small>}</span>
              </DropdownMenuCheckboxItem>)}
              <DropdownMenuSeparator />
              <DropdownMenuItem className={styles.fileDone}>선택 완료</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {controller.sources.some(source => source.unavailableReason) && <p>전체 선택에는 준비된 파일만 포함됩니다. 분석 설정을 완료한 뒤 이 창을 다시 열어 주세요.</p>}
        <p>{controller.saveDescription}</p>
        {controller.description && <p>{controller.description}</p>}
        {controller.rangeGroups.map(group => <fieldset key={group.key} className={styles.rangeGroup}>
          <legend>{group.catalog.label}</legend>
          <div className={styles.range}>
            <label>{group.singleTimestep ? 'timestep' : '시작 timestep'}
              <select aria-label={group.singleTimestep ? 'timestep' : '시작 timestep'} value={group.from ?? ''} disabled={controller.busy || !group.catalog.timesteps.length} onChange={event => controller.setFrom(group.key, Number(event.target.value))}>
                {!group.catalog.timesteps.length && <option value="">선택할 timestep 없음</option>}
                {group.catalog.timesteps.map((step, index) => <option key={step} value={step} disabled={!group.singleTimestep && group.to !== null && step > group.to}>{index + 1}번째 · {step}</option>)}
              </select>
            </label>
            {!group.singleTimestep && <label>종료 timestep
              <select aria-label="종료 timestep" value={group.to ?? ''} disabled={controller.busy || !group.catalog.timesteps.length} onChange={event => controller.setTo(group.key, Number(event.target.value))}>
                {!group.catalog.timesteps.length && <option value="">선택할 timestep 없음</option>}
                {group.catalog.timesteps.map((step, index) => <option key={step} value={step} disabled={group.from !== null && step < group.from}>{index + 1}번째 · {step}</option>)}
              </select>
            </label>}
          </div>
          {group.supportsCsvInterval && <>
            <label>타임스탭 간격 (CSV)
              <input type="text" inputMode="numeric" value={group.intervalInput} disabled={controller.busy}
                aria-invalid={!!group.intervalError} aria-describedby={`interval-help-${group.key}`}
                onChange={event => controller.setInterval(group.key, event.target.value)} />
            </label>
            <p id={`interval-help-${group.key}`}>시작값을 기준으로 범위 내 간격에 맞는 실제 timestep을 선택합니다. 종료값은 간격에 맞지 않으면 제외됩니다. 목록 순번이나 물리시간 간격이 아닙니다.</p>
            {group.intervalError && <p className={styles.error} role="alert">{group.intervalError}</p>}
          </>}
          <p>{group.catalog.timesteps.length
            ? group.singleTimestep
              ? '선택한 timestep 한 개만 저장합니다.'
              : group.supportsCsvInterval
              ? `CSV: ${group.selectedCount.toLocaleString()}개${group.otherCount !== undefined ? ` / 기타 형식: ${group.otherCount.toLocaleString()}개` : ''} timestep`
              : `${group.selectedCount.toLocaleString()}개 timestep · 양 끝 포함`
            : '기록된 timestep이 없습니다. 나중에 목록을 새로고침해 주세요.'}</p>
          {group.mixedSingleTimestep && <p>한 timestep만 저장하는 파일은 시작 timestep만 사용합니다.</p>}
        </fieldset>)}
        {controller.message && <p role="status">{controller.message}</p>}
        {controller.error && <p className={styles.error} role="alert">{controller.error}</p>}
      </div>
      <div className={styles.actions}>
        <button type="button" onClick={controller.reload} disabled={controller.busy || !controller.selectedIds.length}>목록 새로고침</button>
        <button type="button" onClick={controller.busy ? controller.cancel : controller.close}>{controller.busy ? '작업 취소' : '닫기'}</button>
        <button type="button" className={styles.primary} onClick={() => void controller.download()} disabled={!controller.canDownload}><Download size={16} /> 다운로드</button>
      </div>
    </DialogContent>
  </Dialog>;
}
