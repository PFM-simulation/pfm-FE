import {
  getResultFieldTimestepContent,
  listResultFieldTimestepLabels,
  listResultFieldTimesteps,
  type GetResultFieldTimestepContentParams,
  type ResultFieldFile,
  type ResultFieldTimestepsResponse,
  type ResultFieldTimestepContentResponse,
} from '@/lib/api/results';

/**
 * Data boundary consumed by the direct VTK request cache.
 *
 * The production source remains the authenticated result API. Feature-local mock surfaces may
 * inject an in-memory source through `VtkRequestCacheProvider` without teaching the viewer about
 * remote files or bypassing the cache lifecycle.
 */
export interface VtkResultDataSource {
  listTimesteps: (
    resultId: string,
    fieldName: string,
  ) => Promise<ResultFieldTimestepsResponse>;
  listTimestepLabels: (
    resultId: string,
    fieldName: string,
    expectedTotal?: number,
    options?: {
      existingLabels?: number[];
      onPage?: (labels: number[]) => void;
      onCompleteFiles?: (files: ResultFieldFile[]) => void;
    },
  ) => Promise<number[]>;
  getContent: (
    resultId: string,
    fieldName: string,
    timestep: number,
    params?: GetResultFieldTimestepContentParams,
  ) => Promise<ResultFieldTimestepContentResponse>;
}

export const apiVtkResultDataSource: VtkResultDataSource = {
  listTimesteps: listResultFieldTimesteps,
  listTimestepLabels: listResultFieldTimestepLabels,
  getContent: getResultFieldTimestepContent,
};
