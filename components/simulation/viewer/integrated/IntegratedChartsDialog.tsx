'use client';

import { ChevronDown } from 'lucide-react';
import type { ReactElement } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import type { IntegratedChartsController } from './useIntegratedCharts';
import { INTEGRATED_CHART_MAX_SERIES } from './IntegratedChartTypes';
import { IntegratedLineChart } from './IntegratedLineChart';
import styles from './IntegratedCharts.module.css';

export function IntegratedChartsDialog({ controller, jobLabel }: { controller: IntegratedChartsController; jobLabel: string }): ReactElement {
  const steps = controller.catalog?.timesteps ?? [];
  return <Dialog open={controller.open} onOpenChange={open => { if (!open) controller.close(); }}>
    <DialogContent className={styles.dialog}>
      <div className={styles.heading}>
        <DialogTitle>Integrated CSV 그래프</DialogTitle>
        <DialogDescription className={styles.description}>{jobLabel} · integrated_data.csv</DialogDescription>
      </div>
      <div className={styles.body}>
        <div className={styles.controls}>
          <div className={styles.range}>
            <label>시작 timestep<select aria-label="그래프 시작 timestep" value={controller.from ?? ''} disabled={!steps.length || controller.status === 'loadingCatalog'} onChange={event => controller.setFrom(Number(event.target.value))}>
              {!steps.length && <option value="">선택할 timestep 없음</option>}
              {steps.map((step, index) => <option key={step} value={step} disabled={controller.to !== null && step > controller.to}>{index + 1}번째 · {step}</option>)}
            </select></label>
            <label>종료 timestep<select aria-label="그래프 종료 timestep" value={controller.to ?? ''} disabled={!steps.length || controller.status === 'loadingCatalog'} onChange={event => controller.setTo(Number(event.target.value))}>
              {!steps.length && <option value="">선택할 timestep 없음</option>}
              {steps.map((step, index) => <option key={step} value={step} disabled={controller.from !== null && step < controller.from}>{index + 1}번째 · {step}</option>)}
            </select></label>
          </div>
          <p>API 타임스탭 기준 · 양 끝 포함 · 불러온 범위는 다시 열 때 재사용합니다. 최신 데이터는 목록 새로고침을 눌러 주세요.</p>
          <div className={styles.actions}>
            <button type="button" onClick={controller.refresh} disabled={controller.busy}>목록 새로고침</button>
            <button type="button" className={styles.primary} onClick={() => void controller.loadData()} disabled={!controller.canLoad}>데이터 불러오기</button>
            {controller.busy && <button type="button" onClick={controller.cancel}>작업 취소</button>}
          </div>
          {controller.catalog && !steps.length && <p>기록된 timestep이 없습니다. 나중에 목록을 새로고침해 주세요.</p>}
          {controller.table && <>
            <div className={styles.range}>
              <label>X축<select aria-label="X축 열" value={controller.xColumn ?? ''} onChange={event => controller.setXColumn(event.target.value === 'timestep' ? 'timestep' : Number(event.target.value))}>
                <optgroup label="기준 축"><option value="timestep">타임스탭</option></optgroup>
                <optgroup label="CSV 열">
                {controller.table.columns.map(column => <option key={column.index} value={column.index} disabled={!column.numericCount}>{column.name}{!column.numericCount ? ' (수치 없음)' : ''}</option>)}
                </optgroup>
              </select></label>
              <div className={styles.ySelector}><span>Y축 열 · 복수 선택</span><DropdownMenu>
                <DropdownMenuTrigger asChild><button className={styles.yTrigger} type="button" aria-label="Y축 열 선택"><span>{controller.yColumns.length ? `${controller.yColumns.length}개 열 선택됨` : '열을 선택해 주세요'}</span><ChevronDown size={16} /></button></DropdownMenuTrigger>
                <DropdownMenuContent className={styles.columnMenu} align="start" collisionPadding={8} container={typeof document !== 'undefined' && document.fullscreenElement instanceof HTMLElement ? document.fullscreenElement : undefined}>
                  {controller.table.columns.map(column => <DropdownMenuCheckboxItem key={column.index} className={styles.columnOption} checked={controller.yColumns.includes(column.index)}
                    disabled={!column.numericCount || (controller.yColumns.length >= INTEGRATED_CHART_MAX_SERIES && !controller.yColumns.includes(column.index))}
                    onSelect={event => event.preventDefault()} onCheckedChange={() => controller.toggleYColumn(column.index)}>{column.name}{!column.numericCount ? ' (수치 없음)' : ''}</DropdownMenuCheckboxItem>)}
                  <DropdownMenuSeparator /><DropdownMenuItem className={styles.columnOption}>선택 완료</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu></div>
            </div>
            <p>{controller.table.rowCount.toLocaleString()}개 record · 최대 {INTEGRATED_CHART_MAX_SERIES}개 Y열을 한 그래프에 겹쳐 표시 · 공통 X·Y축</p>
          </>}
          {controller.message && <p role="status">{controller.message}</p>}
          {controller.error && <p className={styles.error} role="alert">{controller.error}</p>}
        </div>
        <div className={styles.charts}>{controller.charts.length > 0 && <IntegratedLineChart charts={controller.charts} />}</div>
      </div>
    </DialogContent>
  </Dialog>;
}
