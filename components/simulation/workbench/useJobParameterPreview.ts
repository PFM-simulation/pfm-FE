'use client';

import { useEffect, useState } from 'react';
import {
  getHistoricalJobInputPayload,
  type HistoricalJobInputPayload,
} from '@/lib/api/jobs';
import { normalizeApiError } from '@/lib/api/errors';
import { subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

export interface JobParameterPreviewItem {
  inputName: string;
  parameterLabel: string | null;
  value: string;
}

export interface JobParameterPreviewModel {
  alloyType: string;
  inputTemplate: string;
  tdbFile: string;
  dictionaryVersion: string;
  parameterCount: number;
  parameters: JobParameterPreviewItem[];
  unmappedInputNames: string[];
}

interface JobParameterPreviewState {
  preview: JobParameterPreviewModel | null;
  message: string | null;
  isLoading: boolean;
}

/** Maps the public historical-input DTO into the read-only hover view model. */
function createJobParameterPreviewModel(
  payload: HistoricalJobInputPayload,
): JobParameterPreviewModel {
  return {
    alloyType: payload.alloyType,
    inputTemplate: payload.inputTemplate,
    tdbFile: payload.tdbFile,
    dictionaryVersion: payload.dictionaryVersion,
    parameterCount: payload.parameterCount,
    parameters: payload.requestPayload.parameters.flatMap(parameter => (
      parameter.value === null
        ? []
        : [{
            inputName: parameter.inputName,
            parameterLabel: parameter.parameterLabel,
            value: parameter.value,
          }]
    )),
    unmappedInputNames: [...payload.unmappedInputNames],
  };
}

/** Reads actual values reconstructed from the hovered Job's stored solver input. */
export function useJobParameterPreview(
  simulationId: string,
  jobId: string,
): JobParameterPreviewState {
  const [state, setState] = useState<JobParameterPreviewState>({
    preview: null,
    message: null,
    isLoading: true,
  });

  useEffect(() => {
    let active = true;
    const abort = new AbortController();
    const unsubscribe = subscribeAuthSessionChanged(() => {
      active = false;
      abort.abort();
      setState({ preview: null, message: '로그인 세션이 변경되었습니다.', isLoading: false });
    });

    setState({ preview: null, message: null, isLoading: true });
    void getHistoricalJobInputPayload(jobId, {
      cache: 'no-store',
      signal: abort.signal,
    }).then(payload => {
      if (active) {
        setState({
          preview: createJobParameterPreviewModel(payload),
          message: null,
          isLoading: false,
        });
      }
    }).catch(error => {
      if (active) {
        setState({
          preview: null,
          message: normalizeApiError(error).userMessage,
          isLoading: false,
        });
      }
    });

    return () => {
      active = false;
      abort.abort();
      unsubscribe();
    };
  }, [simulationId, jobId]);

  return state;
}
