'use client';

import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  type CmsAssetDto,
  buildCmsQueryKeys,
  deleteCmsAsset,
} from '@/lib/api/cms';
import { ApiError } from '@/lib/apiClient';
import { getErrorMessage } from '@/lib/cmsUtils';

interface CmsDeleteMutationVariables {
  target: CmsAssetDto;
  operationId: symbol;
}

interface UseCmsAssetDeleteOptions {
  onDeleteStart: () => void;
  onDeleted: (assetId: number) => void;
}

function getCmsAssetDeleteErrorMessage(error: unknown): string {
  if (error instanceof ApiError && (error.status === 409 || error.code === 'CONFLICT')) {
    return '이 자산은 CMS 콘텐츠 또는 페이지에서 사용 중이므로 삭제할 수 없습니다. 참조를 먼저 제거한 뒤 다시 시도해 주세요.';
  }

  return getErrorMessage(error);
}

export function useCmsAssetDelete({
  onDeleteStart,
  onDeleted,
}: UseCmsAssetDeleteOptions) {
  const queryClient = useQueryClient();
  const operationRef = useRef<symbol | null>(null);
  const [target, setTarget] = useState<CmsAssetDto | null>(null);

  const mutation = useMutation({
    onMutate: onDeleteStart,
    mutationFn: ({ target: operationTarget }: CmsDeleteMutationVariables) => (
      deleteCmsAsset(operationTarget.assetId)
    ),
    onSuccess: async (_result, variables) => {
      const deletedAssetId = variables.target.assetId;
      queryClient.removeQueries({
        queryKey: buildCmsQueryKeys.asset(deletedAssetId),
        exact: true,
      });
      queryClient.setQueriesData<CmsAssetDto[]>(
        { queryKey: buildCmsQueryKeys.assetsListRoot() },
        current => current?.filter(asset => asset.assetId !== deletedAssetId),
      );
      onDeleted(deletedAssetId);
      await queryClient.invalidateQueries({ queryKey: buildCmsQueryKeys.assetsRoot() });
      if (operationRef.current !== variables.operationId) return;
      setTarget(current => current?.assetId === deletedAssetId ? null : current);
    },
    onSettled: (_data, _error, variables) => {
      if (operationRef.current === variables.operationId) {
        operationRef.current = null;
      }
    },
  });

  const open = (asset: CmsAssetDto) => {
    if (operationRef.current !== null) return;
    mutation.reset();
    setTarget(asset);
  };

  const close = () => {
    if (operationRef.current !== null || mutation.isPending) return;
    mutation.reset();
    setTarget(null);
  };

  const confirm = () => {
    if (!target || operationRef.current !== null) return;

    const operationId = Symbol(`cms-asset-delete:${target.assetId}`);
    operationRef.current = operationId;
    mutation.reset();
    mutation.mutate({ target, operationId });
  };

  return {
    close,
    confirm,
    errorMessage: mutation.error ? getCmsAssetDeleteErrorMessage(mutation.error) : '',
    isPending: mutation.isPending,
    open,
    target,
  };
}
