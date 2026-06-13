'use client';

import { CheckCircle2, ChevronDown, ChevronUp, Pencil, Play, Plus, Trash2 } from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import type {
  EditableSimulationParameters,
  ManualParameterValue,
  WorkflowState,
} from './workflowTypes';

interface ParameterPanelProps {
  editableParams: EditableSimulationParameters;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isEditing: boolean;
  onToggleEditing: () => void;
  validationErrorDetails: WorkflowState['errorDetails'] | null;
  displayMissingFields: string[];
  getParameterInputClass: (field: string, baseClass?: string) => string;
  manualParameterInputs: Record<string, string>;
  isLoading: boolean;
  canStartSimulation: boolean;
  showStartSimulationButton: boolean;
  mpiPartition: unknown[] | null;
  expectedProcessCount: number | null;
  onAlloySystemChange: (value: string) => void;
  onSolventChange: (value: string) => void;
  onSoluteElementChange: (previousElement: string, nextElement: string) => void;
  onSoluteWeightChange: (element: string, value: string) => void;
  onRemoveSolute: (element: string) => void;
  onAddSolute: () => void;
  onCoolingRateChange: (value: string) => void;
  onDimensionChange: (value: string) => void;
  onGridSizeChange: (index: number, value: string) => void;
  onExtraParameterChange: (key: string, rawValue: string) => void;
  onRemoveExtraParameter: (key: string) => void;
  onSaveParameters: () => void | Promise<void>;
  onStartSimulation: () => void | Promise<void>;
}

function formatElementSymbol(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1).toLowerCase()}`;
}

function normalizeAlloySystem(value: string | null | undefined): string | null {
  if (value == null) return null;
  return value.replace(/\b[A-Za-z]{1,2}\b/g, match => formatElementSymbol(match));
}

function formatManualParameterValue(value: ManualParameterValue) {
  return Array.isArray(value) ? value.join(', ') : String(value);
}

function EditableParameterFields({
  editableParams,
  getParameterInputClass,
  manualParameterInputs,
  isLoading,
  onAlloySystemChange,
  onSolventChange,
  onSoluteElementChange,
  onSoluteWeightChange,
  onRemoveSolute,
  onAddSolute,
  onCoolingRateChange,
  onDimensionChange,
  onGridSizeChange,
  onExtraParameterChange,
  onRemoveExtraParameter,
  onSaveParameters,
}: Pick<
  ParameterPanelProps,
  | 'editableParams'
  | 'getParameterInputClass'
  | 'manualParameterInputs'
  | 'isLoading'
  | 'onAlloySystemChange'
  | 'onSolventChange'
  | 'onSoluteElementChange'
  | 'onSoluteWeightChange'
  | 'onRemoveSolute'
  | 'onAddSolute'
  | 'onCoolingRateChange'
  | 'onDimensionChange'
  | 'onGridSizeChange'
  | 'onExtraParameterChange'
  | 'onRemoveExtraParameter'
  | 'onSaveParameters'
>) {
  return (
    <>
      <div className="space-y-2">
        <div>
          <Label className="text-[10px] text-muted-foreground">합금계</Label>
          <Input
            className={getParameterInputClass('alloySystem')}
            value={editableParams.alloySystem}
            onChange={(event) => onAlloySystemChange(event.target.value)}
          />
        </div>

        <div>
          <Label className="text-[10px] text-muted-foreground">용매 (Solvent)</Label>
          <Input
            className={getParameterInputClass('composition')}
            value={editableParams.composition.solvent}
            onChange={(event) => onSolventChange(event.target.value)}
          />
        </div>

        <div>
          <Label className="text-[10px] text-muted-foreground">용질 조성 (Solutes)</Label>
          {Object.entries(editableParams.composition.solutes).map(([element, weight]) => (
            <div key={element} className="flex items-center gap-1 mt-1">
              <Input
                className={getParameterInputClass('composition', 'h-7 w-16 text-xs')}
                value={element}
                onChange={(event) => onSoluteElementChange(element, event.target.value)}
              />
              <Input
                className={getParameterInputClass('composition', 'h-7 flex-1 text-xs')}
                type="number"
                step="0.01"
                value={weight}
                onChange={(event) => onSoluteWeightChange(element, event.target.value)}
              />
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 flex-shrink-0"
                onClick={() => onRemoveSolute(element)}
              >
                <Trash2 className="h-3 w-3 text-muted-foreground" />
              </Button>
            </div>
          ))}
          <Button
            variant="ghost"
            size="sm"
            className="h-6 text-[10px] mt-1 w-full"
            onClick={onAddSolute}
          >
            <Plus className="h-3 w-3 mr-1" /> 원소 추가
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label className="text-[10px] text-muted-foreground">냉각속도 (K/s)</Label>
            <Input
              className={getParameterInputClass('coolingRate')}
              type="number"
              value={editableParams.coolingRate}
              onChange={(event) => onCoolingRateChange(event.target.value)}
            />
          </div>
          <div>
            <Label className="text-[10px] text-muted-foreground">차원</Label>
            <select
              value={editableParams.dimension}
              onChange={(event) => onDimensionChange(event.target.value)}
              className={getParameterInputClass('dimension', 'h-7 w-full rounded border bg-background px-2 text-xs')}
            >
              <option value="2D">2D</option>
              <option value="3D">3D</option>
            </select>
          </div>
        </div>

        <div>
          <Label className="text-[10px] text-muted-foreground">격자 (X x Y x Z)</Label>
          <div className="flex items-center gap-1">
            {[0, 1, 2].map((index) => (
              <Input
                key={index}
                className={getParameterInputClass('gridSize')}
                type="number"
                value={editableParams.gridSize[index]}
                onChange={(event) => onGridSizeChange(index, event.target.value)}
              />
            ))}
          </div>
        </div>

        {Object.entries(editableParams.extraParameters).length > 0 && (
          <div>
            <Label className="text-[10px] text-muted-foreground">추가 실행 파라미터</Label>
            <div className="mt-1 space-y-1">
              {Object.entries(editableParams.extraParameters).map(([key, value]) => (
                <div key={key} className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)_auto] items-center gap-1">
                  <span className="truncate text-[10px] text-muted-foreground" title={key}>{key}</span>
                  <Input
                    className={getParameterInputClass(key)}
                    type={typeof value === 'number' ? 'number' : 'text'}
                    step={typeof value === 'number' ? 'any' : undefined}
                    value={manualParameterInputs[key] ?? formatManualParameterValue(value)}
                    onChange={(event) => onExtraParameterChange(key, event.target.value)}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => onRemoveExtraParameter(key)}
                  >
                    <Trash2 className="h-3 w-3 text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <Button
        size="sm"
        className="w-full h-8 text-xs mt-2"
        disabled={isLoading}
        onClick={() => void onSaveParameters()}
      >
        <CheckCircle2 className="h-3 w-3 mr-1.5" />
        {isLoading ? '저장 중...' : '파라미터 저장'}
      </Button>
    </>
  );
}

function ParameterSummary({
  editableParams,
  mpiPartition,
  expectedProcessCount,
  showStartSimulationButton,
  canStartSimulation,
  isLoading,
  isEditing,
  onStartSimulation,
}: Pick<
  ParameterPanelProps,
  | 'editableParams'
  | 'mpiPartition'
  | 'expectedProcessCount'
  | 'showStartSimulationButton'
  | 'canStartSimulation'
  | 'isLoading'
  | 'isEditing'
  | 'onStartSimulation'
>) {
  return (
    <>
      {editableParams.alloySystem && (
        <div className="text-xs"><span className="font-medium">합금계:</span> {normalizeAlloySystem(editableParams.alloySystem)}</div>
      )}
      {Object.keys(editableParams.composition.solutes).length > 0 && (
        <div className="text-xs">
          <span className="font-medium">조성:</span>{' '}
          {editableParams.composition.solvent && (
            <span className="inline-block bg-muted rounded px-1.5 py-0.5 mr-1 mt-0.5">
              {formatElementSymbol(editableParams.composition.solvent)} (solvent)
            </span>
          )}
          {Object.entries(editableParams.composition.solutes).map(([element, weight]) => (
            <span key={element} className="inline-block bg-muted rounded px-1.5 py-0.5 mr-1 mt-0.5">
              {formatElementSymbol(element)}: {weight < 1 ? (weight * 100).toFixed(1) : weight}%
            </span>
          ))}
        </div>
      )}
      {editableParams.coolingRate !== 0 && (
        <div className="text-xs"><span className="font-medium">냉각속도:</span> {editableParams.coolingRate} K/s</div>
      )}
      <div className="text-xs"><span className="font-medium">격자:</span> {editableParams.gridSize.join(' x ')}</div>
      <div className="text-xs"><span className="font-medium">차원:</span> {editableParams.dimension}</div>
      {mpiPartition && (
        <div className="text-xs">
          <span className="font-medium">예상 프로세스 수:</span>{' '}
          {expectedProcessCount ?? '-'}{' '}
          <span className="text-muted-foreground">(mpiPartition: [{mpiPartition.join(', ')}])</span>
        </div>
      )}
      {Object.entries(editableParams.extraParameters).length > 0 && (
        <div className="space-y-1 text-xs">
          <div className="font-medium">파라미터 이름: 값</div>
          {Object.entries(editableParams.extraParameters).map(([key, value]) => (
            <div key={key} className="rounded bg-muted px-1.5 py-0.5">
              <span className="font-medium">{key}:</span>{' '}
              <span>{formatManualParameterValue(value)}</span>
            </div>
          ))}
        </div>
      )}
      {showStartSimulationButton && (
        <Button
          size="sm"
          className="mt-2 h-8 w-full text-xs"
          disabled={isLoading || !canStartSimulation || isEditing}
          onClick={() => void onStartSimulation()}
        >
          <Play className="h-3 w-3 mr-1.5" />
          {canStartSimulation ? '시뮬레이션 시작' : '파라미터 검토 필요'}
        </Button>
      )}
    </>
  );
}

export function ParameterPanel({
  editableParams,
  open,
  onOpenChange,
  isEditing,
  onToggleEditing,
  validationErrorDetails,
  displayMissingFields,
  getParameterInputClass,
  manualParameterInputs,
  isLoading,
  canStartSimulation,
  showStartSimulationButton,
  mpiPartition,
  expectedProcessCount,
  onAlloySystemChange,
  onSolventChange,
  onSoluteElementChange,
  onSoluteWeightChange,
  onRemoveSolute,
  onAddSolute,
  onCoolingRateChange,
  onDimensionChange,
  onGridSizeChange,
  onExtraParameterChange,
  onRemoveExtraParameter,
  onSaveParameters,
  onStartSimulation,
}: ParameterPanelProps) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <CardTitle className="text-sm">생성된 파라미터</CardTitle>
              {displayMissingFields.length > 0 && (
                <p className="text-[10px] text-amber-500">
                  누락: {displayMissingFields.join(', ')}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                onClick={onToggleEditing}
                title={isEditing ? '편집 취소' : '파라미터 편집'}
              >
                <Pencil className={`h-3 w-3 ${isEditing ? 'text-primary' : ''}`} />
              </Button>
              <CollapsibleTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  aria-label={open ? '생성된 파라미터 접기' : '생성된 파라미터 펼치기'}
                  title={open ? '접기' : '펼치기'}
                >
                  {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </Button>
              </CollapsibleTrigger>
            </div>
          </div>
        </CardHeader>
        <CollapsibleContent>
          <CardContent className="space-y-2 pt-0">
            {validationErrorDetails && (
              <ApiErrorNotice
                error={validationErrorDetails}
                showDetails
                compact
              />
            )}
            {isEditing ? (
              <EditableParameterFields
                editableParams={editableParams}
                getParameterInputClass={getParameterInputClass}
                manualParameterInputs={manualParameterInputs}
                isLoading={isLoading}
                onAlloySystemChange={onAlloySystemChange}
                onSolventChange={onSolventChange}
                onSoluteElementChange={onSoluteElementChange}
                onSoluteWeightChange={onSoluteWeightChange}
                onRemoveSolute={onRemoveSolute}
                onAddSolute={onAddSolute}
                onCoolingRateChange={onCoolingRateChange}
                onDimensionChange={onDimensionChange}
                onGridSizeChange={onGridSizeChange}
                onExtraParameterChange={onExtraParameterChange}
                onRemoveExtraParameter={onRemoveExtraParameter}
                onSaveParameters={onSaveParameters}
              />
            ) : (
              <ParameterSummary
                editableParams={editableParams}
                mpiPartition={mpiPartition}
                expectedProcessCount={expectedProcessCount}
                showStartSimulationButton={showStartSimulationButton}
                canStartSimulation={canStartSimulation}
                isLoading={isLoading}
                isEditing={isEditing}
                onStartSimulation={onStartSimulation}
              />
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
