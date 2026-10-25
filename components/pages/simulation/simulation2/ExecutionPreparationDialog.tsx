'use client';

import { useEffect, useState } from 'react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { ExecutionOptions, ExecutionReviewValue } from './executionPreparation';

interface Props {
  open: boolean;
  busy: boolean;
  error: string | null;
  fingerprint: string | null;
  values: ExecutionReviewValue[];
  options: ExecutionOptions;
  onCancel: () => void;
  onConfirm: () => void;
  onManualMpi: () => void;
  onAutomaticMpi: () => void;
}

/** Shows the exact saved values whose review will be approved by the preparation request. */
export function ExecutionPreparationDialog(props: Props) {
  const { language } = useOptionalLanguage();
  const ko = language === 'ko';
  const [approved, setApproved] = useState(false);
  const optionKey = JSON.stringify(props.options);
  useEffect(() => { setApproved(false); }, [props.open, props.fingerprint, optionKey]);
  return <Dialog open={props.open} onOpenChange={open => { if (!open) props.onCancel(); }}>
    <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{ko ? '실행 준비' : 'Prepare simulation'}</DialogTitle>
        <DialogDescription>{ko
          ? '저장된 입력·TDB·실행 자산을 점검합니다. 빌드와 노드 상태는 실제 실행 시 다시 확인하며, 물리적 타당성을 보증하는 검증은 아닙니다. 이 단계에서는 시뮬레이션을 제출하지 않습니다.'
          : 'Check saved input, TDB and execution assets. Build and node availability are checked again when running; this does not certify physical validity. This step does not submit a simulation.'}</DialogDescription>
      </DialogHeader>
      <p className="text-sm font-medium">{ko ? `검토할 제안값 ${props.values.length}개` : `${props.values.length} proposed values to review`}</p>
      {props.values.length > 0 && <div className="max-h-64 overflow-auto rounded border">
        <table className="w-full text-sm"><thead><tr><th className="p-2 text-left">{ko ? '항목' : 'Input'}</th><th className="p-2 text-left">{ko ? '저장된 값' : 'Saved value'}</th></tr></thead>
          <tbody>{props.values.map(value => <tr key={value.inputName} className="border-t"><td className="break-all p-2">{value.label}<span className="block text-xs text-muted-foreground">{value.inputName}</span></td><td className="break-all p-2 font-mono">{value.value}</td></tr>)}</tbody>
        </table>
      </div>}
      <p className="break-all text-sm">TDB: {props.options.tdbFile || (ko ? '저장된 입력의 기본 TDB' : 'Saved input default')}</p>
      <p className="break-all text-sm">MPI: {props.options.mpiNodes.join(', ') || (ko ? '자동 할당' : 'Automatic allocation')}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={props.busy} onClick={props.onAutomaticMpi}>{ko ? '자동 할당' : 'Automatic allocation'}</Button>
        <Button type="button" variant="outline" disabled={props.busy} onClick={props.onManualMpi}>{ko ? 'MPI 노드 선택' : 'Select MPI nodes'}</Button>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={approved} disabled={props.busy} onChange={event => setApproved(event.target.checked)} />
        {ko ? `표시된 저장값과 실행 옵션을 확인했으며, 제안값 ${props.values.length}개의 사용에 동의합니다.`
          : `I reviewed the saved values and execution options and approve these ${props.values.length} proposed values.`}
      </label>
      {props.error && <p role="alert" className="text-sm text-destructive">{props.error}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={props.onCancel}>{ko ? '닫기' : 'Close'}</Button>
        <Button type="button" disabled={!approved || props.busy} onClick={props.onConfirm}>{props.busy
          ? (ko ? '실행 준비 확인 중…' : 'Preparing…')
          : (ko ? '승인하고 실행 준비' : 'Approve and prepare')}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
