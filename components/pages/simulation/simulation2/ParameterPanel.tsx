import { useId, useState } from 'react';

import { CheckCircle2, Plus, Trash2 } from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { cn } from '@/lib/utils';

import type { EditableSimulationParameters, WorkflowState } from './workflowTypes';

interface EditableParameterFieldsProps {
  editableParams: EditableSimulationParameters;
  hasUnsavedChanges: boolean;
  displayMissingFields: string[];
  getParameterInputClass: (field: string, baseClass?: string) => string;
  manualParameterInputs: Record<string, string>;
  isLoading: boolean;
  mpiPartition: unknown[] | null;
  expectedProcessCount: number | null;
  onAlloySystemChange: (value: string) => void;
  onSolventChange: (value: string) => void;
  onSoluteElementChange: (previousElement: string, nextElement: string) => void;
  onSoluteWeightChange: (element: string, value: string) => void;
  onAddSolute: () => void;
  onRemoveSolute: (element: string) => void;
  onCoolingRateChange: (value: string) => void;
  onDimensionChange: (value: string) => void;
  onGridSizeChange: (index: number, value: string) => void;
  onSimulationTypeChange: (value: EditableSimulationParameters['simulationType']) => void;
  onExtraParameterChange: (key: string, rawValue: string) => void;
  onExtraParameterRemove: (key: string) => void;
  onSaveParameters: () => void | Promise<void>;
}

function EditableParameterFields({
  editableParams,
  hasUnsavedChanges,
  displayMissingFields,
  getParameterInputClass,
  manualParameterInputs,
  isLoading,
  mpiPartition,
  expectedProcessCount,
  onAlloySystemChange,
  onSolventChange,
  onSoluteElementChange,
  onSoluteWeightChange,
  onAddSolute,
  onRemoveSolute,
  onCoolingRateChange,
  onDimensionChange,
  onGridSizeChange,
  onSimulationTypeChange,
  onExtraParameterChange,
  onExtraParameterRemove,
  onSaveParameters,
}: EditableParameterFieldsProps) {
  const { t } = useOptionalLanguage();
  const fieldIdPrefix = useId();
  const [extraParameterKey, setExtraParameterKey] = useState('');
  const [extraParameterValue, setExtraParameterValue] = useState('');
  const soluteEntries = Object.entries(editableParams.composition.solutes);
  const extraParameterEntries = Object.entries(editableParams.extraParameters ?? {});
  const getFieldId = (field: string) => `${fieldIdPrefix}-${field}`;

  const handleAddExtraParameter = () => {
    const normalizedKey = extraParameterKey.trim();
    if (!normalizedKey) {
      return;
    }
    onExtraParameterChange(normalizedKey, extraParameterValue);
    setExtraParameterKey('');
    setExtraParameterValue('');
  };

  return (
    <div className="space-y-4 text-sm">
      <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        {t('simulation2.parameters.appliedHint')}
      </div>

      {displayMissingFields.length > 0 && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {t('simulation2.parameters.requiredPrefix')} {displayMissingFields.join(', ')}
        </div>
      )}

      {mpiPartition && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {t('simulation2.parameters.mpiDetected')} {mpiPartition.length}
          {t('simulation2.parameters.mpiNodesSuffix')}
          {typeof expectedProcessCount === 'number'
            ? `, ${t('simulation2.parameters.expectedProcesses')} ${expectedProcessCount}${t('simulation2.parameters.processSuffix')}`
            : ''}
          {t('simulation2.parameters.mpiRunSuffix')}
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={getFieldId('alloy-system')} className="text-xs text-slate-500">
            {t('simulation2.parameters.alloySystem')}
          </Label>
          <Input
            id={getFieldId('alloy-system')}
            name="alloySystem"
            value={editableParams.alloySystem}
            onChange={(event) => onAlloySystemChange(event.target.value)}
            className={getParameterInputClass('alloy_system')}
            placeholder={t('simulation2.parameters.alloyPlaceholder')}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={getFieldId('solvent')} className="text-xs text-slate-500">
            {t('simulation2.parameters.solvent')}
          </Label>
          <Input
            id={getFieldId('solvent')}
            name="composition.solvent"
            value={editableParams.composition.solvent}
            onChange={(event) => onSolventChange(event.target.value)}
            className={getParameterInputClass('composition')}
            placeholder={t('simulation2.parameters.solventPlaceholder')}
          />
        </div>
      </div>

      <div className="space-y-2 rounded-md border border-slate-200 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            {t('simulation2.parameters.composition')}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={onAddSolute} disabled={isLoading}>
            <Plus className="mr-1 h-3.5 w-3.5" /> {t('simulation2.parameters.addElement')}
          </Button>
        </div>
        <div className="space-y-2">
          {soluteEntries.map(([element, ratio], index) => {
            const elementInputId = getFieldId(`solute-${index}-element`);
            const ratioInputId = getFieldId(`solute-${index}-ratio`);
            const elementInputLabel = `${t('simulation2.parameters.composition')} ${index + 1} ${t('simulation2.parameters.parameterNamePlaceholder')}`;
            const ratioInputLabel = `${t('simulation2.parameters.composition')} ${element} ${t('simulation2.parameters.valuePlaceholder')}`;
            const removeElementLabel = `${t('simulation2.parameters.delete')} ${element}`;

            return (
              <div key={element} className="grid grid-cols-[minmax(0,1fr)_120px_36px] items-center gap-2">
                <Label htmlFor={elementInputId} className="sr-only">
                  {elementInputLabel}
                </Label>
                <Input
                  id={elementInputId}
                  name={`composition.solutes.${index}.element`}
                  value={element}
                  onChange={(event) => onSoluteElementChange(element, event.target.value)}
                  className={cn(getParameterInputClass('composition'), 'text-xs')}
                />
                <Label htmlFor={ratioInputId} className="sr-only">
                  {ratioInputLabel}
                </Label>
                <Input
                  id={ratioInputId}
                  name={`composition.solutes.${index}.ratio`}
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={ratio}
                  onChange={(event) => onSoluteWeightChange(element, event.target.value)}
                  className={cn(getParameterInputClass('composition'), 'text-right text-xs')}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={isLoading}
                  onClick={() => onRemoveSolute(element)}
                  title={removeElementLabel}
                  aria-label={removeElementLabel}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={getFieldId('cooling-rate')} className="text-xs text-slate-500">
            {t('simulation2.parameters.coolingRate')}
          </Label>
          <Input
            id={getFieldId('cooling-rate')}
            name="coolingRate"
            type="number"
            step="0.01"
            value={editableParams.coolingRate}
            onChange={(event) => onCoolingRateChange(event.target.value)}
            className={getParameterInputClass('cooling_rate')}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={getFieldId('dimension')} className="text-xs text-slate-500">
            {t('simulation2.parameters.dimension')}
          </Label>
          <Input
            id={getFieldId('dimension')}
            name="dimension"
            value={editableParams.dimension}
            onChange={(event) => onDimensionChange(event.target.value)}
            className={getParameterInputClass('dimension')}
          />
        </div>
        <fieldset className="min-w-0 space-y-1">
          <legend className="text-xs text-slate-500">{t('simulation2.parameters.gridSize')}</legend>
          <div className="grid grid-cols-3 gap-2">
            {editableParams.gridSize.map((value, index) => (
              <Input
                key={index}
                id={getFieldId(`grid-size-${index}`)}
                name={`gridSize.${index}`}
                type="number"
                value={value}
                onChange={(event) => onGridSizeChange(index, event.target.value)}
                className={getParameterInputClass('grid_size')}
                aria-label={`${t('simulation2.parameters.gridSize')} ${index + 1}`}
              />
            ))}
          </div>
        </fieldset>
        <div className="space-y-1">
          <Label htmlFor={getFieldId('simulation-type')} className="text-xs text-slate-500">
            {t('simulation2.parameters.simulationType')}
          </Label>
          <Select
            name="simulationType"
            value={editableParams.simulationType}
            onValueChange={(value) => onSimulationTypeChange(value as EditableSimulationParameters['simulationType'])}
          >
            <SelectTrigger id={getFieldId('simulation-type')} className="text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="spinodal">Spinodal</SelectItem>
              <SelectItem value="nucleation">Nucleation</SelectItem>
              <SelectItem value="growth">Growth</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <fieldset className="min-w-0 space-y-2 rounded-md border border-slate-200 p-3">
        <legend className="text-xs font-medium text-slate-500">
          {t('simulation2.parameters.extraParameters')}
        </legend>
        {extraParameterEntries.length > 0 ? (
          <div className="space-y-2">
            {extraParameterEntries.map(([key, value], index) => {
              const keyInputId = getFieldId(`extra-${index}-key`);
              const valueInputId = getFieldId(`extra-${index}-value`);
              const keyInputLabel = `${t('simulation2.parameters.extraParameters')} ${index + 1} ${t('simulation2.parameters.parameterNamePlaceholder')}`;
              const valueInputLabel = `${t('simulation2.parameters.extraParameters')} ${key} ${t('simulation2.parameters.valuePlaceholder')}`;
              const removeParameterLabel = `${t('simulation2.parameters.delete')} ${key}`;

              return (
                <div key={key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_36px] items-center gap-2">
                  <Label htmlFor={keyInputId} className="sr-only">
                    {keyInputLabel}
                  </Label>
                  <Input
                    id={keyInputId}
                    name={`extraParameters.${index}.key`}
                    value={key}
                    disabled
                    className="bg-slate-50 text-xs"
                  />
                  <Label htmlFor={valueInputId} className="sr-only">
                    {valueInputLabel}
                  </Label>
                  <Input
                    id={valueInputId}
                    name={`extraParameters.${index}.value`}
                    value={manualParameterInputs[key] ?? String(value ?? '')}
                    onChange={(event) => onExtraParameterChange(key, event.target.value)}
                    className="text-xs"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => onExtraParameterRemove(key)}
                    disabled={isLoading}
                    title={removeParameterLabel}
                    aria-label={removeParameterLabel}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500">{t('simulation2.parameters.noExtraParameters')}</p>
        )}
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
          <Label htmlFor={getFieldId('new-extra-key')} className="sr-only">
            {t('simulation2.parameters.parameterNamePlaceholder')}
          </Label>
          <Input
            id={getFieldId('new-extra-key')}
            name="newExtraParameter.key"
            value={extraParameterKey}
            onChange={(event) => setExtraParameterKey(event.target.value)}
            className="text-xs"
            placeholder={t('simulation2.parameters.parameterNamePlaceholder')}
          />
          <Label htmlFor={getFieldId('new-extra-value')} className="sr-only">
            {t('simulation2.parameters.valuePlaceholder')}
          </Label>
          <Input
            id={getFieldId('new-extra-value')}
            name="newExtraParameter.value"
            value={extraParameterValue}
            onChange={(event) => setExtraParameterValue(event.target.value)}
            className="text-xs"
            placeholder={t('simulation2.parameters.valuePlaceholder')}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAddExtraParameter}
            disabled={isLoading || !extraParameterKey.trim()}
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> {t('simulation2.parameters.add')}
          </Button>
        </div>
      </fieldset>

      <div className="flex justify-end">
        <Button disabled={isLoading || !hasUnsavedChanges} onClick={() => void onSaveParameters()}>
          {isLoading ? t('simulation2.parameters.saving') : t('simulation2.parameters.save')}
        </Button>
      </div>
    </div>
  );
}

interface ParameterPanelProps {
  editableParams: EditableSimulationParameters;
  hasUnsavedChanges: boolean;
  validationErrorDetails: WorkflowState['errorDetails'] | null;
  displayMissingFields: string[];
  getParameterInputClass: (field: string, baseClass?: string) => string;
  manualParameterInputs: Record<string, string>;
  isLoading: boolean;
  mpiPartition: unknown[] | null;
  expectedProcessCount: number | null;
  onAlloySystemChange: (value: string) => void;
  onSolventChange: (value: string) => void;
  onSoluteElementChange: (previousElement: string, nextElement: string) => void;
  onSoluteWeightChange: (element: string, value: string) => void;
  onAddSolute: () => void;
  onRemoveSolute: (element: string) => void;
  onCoolingRateChange: (value: string) => void;
  onDimensionChange: (value: string) => void;
  onGridSizeChange: (index: number, value: string) => void;
  onSimulationTypeChange: (value: EditableSimulationParameters['simulationType']) => void;
  onExtraParameterChange: (key: string, rawValue: string) => void;
  onExtraParameterRemove: (key: string) => void;
  onSaveParameters: () => void | Promise<void>;
}

export function ParameterPanel({
  editableParams,
  hasUnsavedChanges,
  validationErrorDetails,
  displayMissingFields,
  getParameterInputClass,
  manualParameterInputs,
  isLoading,
  mpiPartition,
  expectedProcessCount,
  onAlloySystemChange,
  onSolventChange,
  onSoluteElementChange,
  onSoluteWeightChange,
  onAddSolute,
  onRemoveSolute,
  onCoolingRateChange,
  onDimensionChange,
  onGridSizeChange,
  onSimulationTypeChange,
  onExtraParameterChange,
  onExtraParameterRemove,
  onSaveParameters,
}: ParameterPanelProps) {
  const { t } = useOptionalLanguage();

  return (
    <Card className="border-slate-200 bg-white">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-3">
          <CardTitle className="text-sm">{t('simulation2.parameters.editorTitle')}</CardTitle>
          <div className="flex items-center gap-2 text-xs text-emerald-700">
            <CheckCircle2 className="h-4 w-4" /> {t('simulation2.parameters.appliedParameters')}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 pt-0">
        {validationErrorDetails && <ApiErrorNotice error={validationErrorDetails} showDetails compact />}
        <EditableParameterFields
          editableParams={editableParams}
          hasUnsavedChanges={hasUnsavedChanges}
          displayMissingFields={displayMissingFields}
          getParameterInputClass={getParameterInputClass}
          manualParameterInputs={manualParameterInputs}
          isLoading={isLoading}
          mpiPartition={mpiPartition}
          expectedProcessCount={expectedProcessCount}
          onAlloySystemChange={onAlloySystemChange}
          onSolventChange={onSolventChange}
          onSoluteElementChange={onSoluteElementChange}
          onSoluteWeightChange={onSoluteWeightChange}
          onAddSolute={onAddSolute}
          onRemoveSolute={onRemoveSolute}
          onCoolingRateChange={onCoolingRateChange}
          onDimensionChange={onDimensionChange}
          onGridSizeChange={onGridSizeChange}
          onSimulationTypeChange={onSimulationTypeChange}
          onExtraParameterChange={onExtraParameterChange}
          onExtraParameterRemove={onExtraParameterRemove}
          onSaveParameters={onSaveParameters}
        />
      </CardContent>
    </Card>
  );
}
