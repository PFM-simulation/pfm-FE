import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThermalProfileEditor } from '@/components/pages/simulation/simulation2/ThermalProfileEditor';
import {
  buildReplaceManualSimulationParametersBody, buildSimulationInputPreviewBody, cloneEditableParams,
  getEditableCanonicalSimulationParameters, hasUnappliedCanonicalParameterValues,
} from '@/components/pages/simulation/simulation2/simulationParameterMappers';
import { executionInputSnapshot } from '@/components/pages/simulation/simulation2/executionPreparation';
import { isThermalProfile, readChatProfile, readThermalCsv, toThermalCsv, type ThermalProfile } from '@/lib/thermalProfile';
import { parameterSnapshot } from './fixtures/parameterContract';

const cycle: ThermalProfile = [[0, 800], [20, 900], [140, 900], [155, 750]];
const chat = 'TSTART=800\nEND_TIME=155\nTEMP_PROFILE_LIST_BEGIN\n' + toThermalCsv(cycle) + 'TEMP_PROFILE_LIST_END';
const base = parameterSnapshot([['COOLRATE', '-3.0D0']]);
const stored = { ...base, thermalProfile: cycle };
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
afterEach(cleanup);

describe('thermal profile', () => {
  it('round trips signed input, preview, save and explicit clear', () => {
    const params = getEditableCanonicalSimulationParameters(stored)!;
    expect(params.thermalProfile).toEqual(cycle);
    const draft = cloneEditableParams(params);
    draft.thermalProfile![1][1] = 865;
    expect(hasUnappliedCanonicalParameterValues(stored, draft)).toBe(true);
    expect(executionInputSnapshot(stored)).not.toBe(executionInputSnapshot(draft as unknown as Record<string, unknown>));
    expect(buildReplaceManualSimulationParametersBody(params)?.thermalProfile).toEqual(cycle);
    expect(buildSimulationInputPreviewBody(params, { simulationTitle: null })?.thermalProfile).toEqual(cycle);
    expect(buildReplaceManualSimulationParametersBody({ ...params, thermalProfile: null })?.thermalProfile).toBeNull();
    expect(buildReplaceManualSimulationParametersBody(getEditableCanonicalSimulationParameters(base)!)).not.toHaveProperty('thermalProfile');
    expect(getEditableCanonicalSimulationParameters({ ...stored, thermalProfile: [[0, 999]] })).toBeNull();
  });
  it('imports the Worker table without applying assignments from chat', () => {
    expect(readChatProfile('WF2=0.3\n' + chat)).toEqual(cycle);
    expect(readChatProfile(chat + '\n' + chat)).toBeNull();
    expect(readChatProfile(chat.replace('155\n','100\n'))).toBeNull();
    expect(readThermalCsv(toThermalCsv(cycle))).toEqual(cycle);
    expect(isThermalProfile(Array.from({ length: 198 }, (_, i) => [i, 725]))).toBe(true);
    expect(isThermalProfile(Array.from({ length: 199 }, (_, i) => [i, 725]))).toBe(false);
  });
  it.each(['', '0,900\n1,200', 'time,temp\n0,900\n0,800', 'time,temp\n0,900\n1,700,800',
    'time,temp\n0,900\n1,1e309', 'time,temp\n1,800\n2,900', 'time,temp\n0,900\n1,800\nX=1',
    'time,temp\n0,900\n0.0000001,750', 'time,temp\n0,900\n1,-1'])('rejects invalid input %s', text => {
    expect(readThermalCsv(text)).toBeNull();
  });
  it('stages changes in the dialog until confirmed', () => {
    const onChange = vi.fn();
    render(<ThermalProfileEditor ko disabled={false} parameters={[]} onChange={onChange} chatText={chat} />);
    click('구간 설정');
    click('최근 채팅 온도표 가져오기');
    for (const label of ['가열', '유지', '냉각']) expect(screen.getByText(label)).toBeTruthy();
    click('+ 구간 추가');
    expect((screen.getByRole('button', { name: '구간 반영' }) as HTMLButtonElement).disabled).toBe(true);
    click('구간 삭제 4');
    expect(onChange).not.toHaveBeenCalled();
    click('구간 반영');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(cycle);
  });
  it('blocks out-of-range temperatures and permits clearing a saved profile', () => {
    const onChange = vi.fn();
    render(<ThermalProfileEditor ko={false} disabled={false} parameters={[{ inputName: 'ITMIN', value: '760' }]} value={cycle} onChange={onChange} />);
    click('Edit stages');
    expect((screen.getByRole('button', { name: 'Apply stages' }) as HTMLButtonElement).disabled).toBe(true);
    click('Clear stages');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(null);
  });
});
