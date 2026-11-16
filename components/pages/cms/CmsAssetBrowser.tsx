'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  ChevronRight,
  Eye,
  File,
  FileImage,
  FileText,
  Folder,
  FolderOpen,
  Loader2,
  Move,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';

import { CmsImage } from '@/components/cms/CmsImage';
import { MobileExpandableListItem } from '@/components/common/MobileExpandableListItem';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  CmsAssetDto,
  UpdateCmsAssetRequestDto,
  buildCmsQueryKeys,
  collectAllCmsAssets,
  importCmsAsset,
  updateCmsAsset,
  uploadCmsAsset,
} from '@/lib/api/cms';
import { getErrorMessage, resolveCmsAssetContentUrl, resolveCmsAssetUrl } from '@/lib/cmsUtils';
import { getCompleteCollectionQueryOptions } from '@/lib/queryPolicies';
import { useCmsAssetDelete } from '@/components/pages/cms/useCmsAssetDelete';

export type CmsAssetBrowserMode = 'manage' | 'select';
export type CmsAssetKind = 'any' | 'image';

interface CmsAssetBrowserProps {
  mode?: CmsAssetBrowserMode;
  assetKind?: CmsAssetKind;
  initialFiles?: File[];
  onSelectAsset?: (asset: CmsAssetDto) => void;
}

type CmsFolderEntry = {
  type: 'folder';
  name: string;
  path: string;
};

type CmsFileEntry = {
  type: 'file';
  asset: CmsAssetDto;
};

type CmsEntry = CmsFolderEntry | CmsFileEntry;
type CmsAssetEditMode = 'rename' | 'move' | null;
type CmsUploadMutationVariables = {
  files: File[];
  targetFolderPath: string;
};
type CmsUploadMutationResult = {
  uploadedAssets: CmsAssetDto[];
  failedFiles: Array<{ fileName: string; error: unknown }>;
};
type CmsFolderTreeNode = {
  path: string;
  name: string;
  depth: number;
  hasChildren: boolean;
};

const ROOT_FOLDER = '';
const ROOT_LABEL = 'CMS';

function normalizeAssetPath(value: string): string {
  return value
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '');
}

function getAssetDirectoryPath(asset: CmsAssetDto): string {
  const normalizedPath = normalizeAssetPath(asset.sourceRelativePath || asset.fileName);
  const segments = normalizedPath.split('/').filter(Boolean);
  segments.pop();

  return segments.join('/');
}

function getAssetDisplayPath(asset: CmsAssetDto): string {
  return normalizeAssetPath(asset.sourceRelativePath || asset.fileName || String(asset.assetId));
}

function getFolderDisplayName(folderPath: string): string {
  return folderPath ? folderPath.split('/').filter(Boolean).pop() || folderPath : ROOT_LABEL;
}

function getParentFolderPath(folderPath: string): string | null {
  const segments = normalizeAssetPath(folderPath).split('/').filter(Boolean);
  if (segments.length === 0) return null;
  segments.pop();

  return segments.join('/');
}

function getFolderAncestorPaths(folderPath: string): string[] {
  const segments = normalizeAssetPath(folderPath).split('/').filter(Boolean);
  const ancestors = [ROOT_FOLDER];

  for (let index = 1; index < segments.length; index += 1) {
    ancestors.push(segments.slice(0, index).join('/'));
  }

  return ancestors;
}

function buildAssetPath(directoryPath: string, fileName: string): string {
  const normalizedDirectoryPath = normalizeAssetPath(directoryPath);
  return normalizedDirectoryPath ? `${normalizedDirectoryPath}/${fileName}` : fileName;
}

function isImageAsset(asset: CmsAssetDto): boolean {
  return (asset.contentType || '').toLowerCase().startsWith('image/');
}

function isVideoAsset(asset: CmsAssetDto): boolean {
  return (asset.contentType || '').toLowerCase().startsWith('video/');
}

function isPdfAsset(asset: CmsAssetDto): boolean {
  return (asset.contentType || '').toLowerCase() === 'application/pdf';
}

function getAssetContentUrl(asset: CmsAssetDto): string {
  return resolveCmsAssetUrl(asset.contentPath || resolveCmsAssetContentUrl(asset.assetId));
}

function formatBytes(sizeBytes: number): string {
  if (!Number.isFinite(sizeBytes) || sizeBytes < 0) return '-';
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  if (sizeBytes < 1024 * 1024) return `${(sizeBytes / 1024).toFixed(1)} KB`;

  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

function buildFolderPaths(assets: CmsAssetDto[]): string[] {
  const folderPaths = new Set<string>([ROOT_FOLDER]);

  assets.forEach((asset) => {
    const directoryPath = getAssetDirectoryPath(asset);
    if (!directoryPath) return;

    const segments = directoryPath.split('/').filter(Boolean);
    segments.forEach((_segment, index) => {
      folderPaths.add(segments.slice(0, index + 1).join('/'));
    });
  });

  return Array.from(folderPaths).sort((left, right) => {
    if (left === ROOT_FOLDER) return -1;
    if (right === ROOT_FOLDER) return 1;

    return left.localeCompare(right);
  });
}

function buildFolderTreeNodes(
  folderPaths: string[],
  expandedFolderPaths: Set<string>,
): CmsFolderTreeNode[] {
  const childrenByParent = new Map<string, string[]>();

  folderPaths.forEach((folderPath) => {
    if (folderPath === ROOT_FOLDER) return;
    const parentPath = getParentFolderPath(folderPath) ?? ROOT_FOLDER;
    const children = childrenByParent.get(parentPath) ?? [];
    children.push(folderPath);
    childrenByParent.set(parentPath, children);
  });

  childrenByParent.forEach((children) => {
    children.sort((left, right) => getFolderDisplayName(left).localeCompare(getFolderDisplayName(right)));
  });

  const nodes: CmsFolderTreeNode[] = [];
  const appendNode = (folderPath: string) => {
    const children = childrenByParent.get(folderPath) ?? [];
    nodes.push({
      path: folderPath,
      name: getFolderDisplayName(folderPath),
      depth: folderPath ? folderPath.split('/').length - 1 : 0,
      hasChildren: children.length > 0,
    });

    if (expandedFolderPaths.has(folderPath)) {
      children.forEach(appendNode);
    }
  };

  appendNode(ROOT_FOLDER);

  return nodes;
}

function buildFolderEntries(
  assets: CmsAssetDto[],
  currentPath: string,
  searchTerm: string,
): CmsEntry[] {
  const normalizedCurrentPath = normalizeAssetPath(currentPath);
  const normalizedSearchTerm = searchTerm.trim().toLowerCase();

  if (normalizedSearchTerm) {
    return assets
      .filter((asset) => getAssetDisplayPath(asset).toLowerCase().includes(normalizedSearchTerm))
      .sort((left, right) => getAssetDisplayPath(left).localeCompare(getAssetDisplayPath(right)))
      .map((asset) => ({ type: 'file', asset }));
  }

  const childFolders = new Map<string, CmsFolderEntry>();
  const files: CmsFileEntry[] = [];

  assets.forEach((asset) => {
    const normalizedAssetPath = getAssetDisplayPath(asset);
    const segments = normalizedAssetPath.split('/').filter(Boolean);
    const currentSegments = normalizedCurrentPath
      ? normalizedCurrentPath.split('/').filter(Boolean)
      : [];

    if (
      currentSegments.length > 0
      && currentSegments.some((segment, index) => segments[index] !== segment)
    ) {
      return;
    }

    const remainingSegments = segments.slice(currentSegments.length);
    if (remainingSegments.length > 1) {
      const folderName = remainingSegments[0];
      const folderPath = [...currentSegments, folderName].join('/');
      childFolders.set(folderPath, {
        type: 'folder',
        name: folderName,
        path: folderPath,
      });
      return;
    }

    if (remainingSegments.length === 1 || normalizedCurrentPath === getAssetDirectoryPath(asset)) {
      files.push({ type: 'file', asset });
    }
  });

  return [
    ...Array.from(childFolders.values()).sort((left, right) => left.name.localeCompare(right.name)),
    ...files.sort((left, right) => left.asset.fileName.localeCompare(right.asset.fileName)),
  ];
}

function assetMatchesList(
  asset: CmsAssetDto,
  searchTerm: string,
  contentTypePrefix?: string,
): boolean {
  if (contentTypePrefix && !asset.contentType.startsWith(contentTypePrefix)) return false;
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase();
  if (!normalizedSearch) return true;
  return `${asset.fileName} ${asset.sourceRelativePath}`.toLocaleLowerCase().includes(normalizedSearch);
}

function renderAssetIcon(asset: CmsAssetDto) {
  if (isImageAsset(asset)) return <FileImage className="h-4 w-4" />;
  if ((asset.contentType || '').startsWith('text/') || isPdfAsset(asset)) return <FileText className="h-4 w-4" />;

  return <File className="h-4 w-4" />;
}

function CmsAssetPreview({ asset }: { asset: CmsAssetDto | null }) {
  if (!asset) {
    return (
      <div className="flex h-full min-h-[280px] items-center justify-center rounded-md border border-dashed p-6 text-sm text-muted-foreground">
        파일을 선택하면 미리보기가 표시됩니다.
      </div>
    );
  }

  const contentUrl = getAssetContentUrl(asset);

  return (
    <div className="space-y-4 pb-1 [@media(pointer:coarse)]:[&_button]:min-h-11 [@media(pointer:coarse)]:[&_input]:min-h-11">
      <div className="flex min-h-[280px] items-center justify-center overflow-hidden rounded-md border bg-muted/20">
        {isImageAsset(asset) ? (
          <CmsImage
            src={contentUrl}
            alt={asset.fileName}
            width={900}
            sizes="(min-width: 640px) 540px, calc(100vw - 48px)"
            height={600}
            className="max-h-[360px] w-auto object-contain"
          />
        ) : isVideoAsset(asset) ? (
          <video src={contentUrl} controls className="max-h-[360px] w-full" />
        ) : isPdfAsset(asset) ? (
          <iframe title={asset.fileName} src={contentUrl} className="h-[360px] w-full" />
        ) : (
          <div className="p-6 text-center text-sm text-muted-foreground">
            이 파일 형식은 브라우저 미리보기를 제공하지 않습니다.
          </div>
        )}
      </div>

      <dl className="grid gap-2 text-sm">
        <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-2">
          <dt className="text-muted-foreground">Asset ID</dt>
          <dd>{asset.assetId}</dd>
        </div>
        <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-2">
          <dt className="text-muted-foreground">파일명</dt>
          <dd className="break-all">{asset.fileName}</dd>
        </div>
        <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-2">
          <dt className="text-muted-foreground">경로</dt>
          <dd className="break-all">{asset.sourceRelativePath}</dd>
        </div>
        <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-2">
          <dt className="text-muted-foreground">MIME</dt>
          <dd>{asset.contentType}</dd>
        </div>
        <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-2">
          <dt className="text-muted-foreground">크기</dt>
          <dd>{formatBytes(asset.sizeBytes)}</dd>
        </div>
      </dl>
    </div>
  );
}

export function CmsAssetBrowser({
  mode = 'manage',
  assetKind = 'any',
  initialFiles,
  onSelectAsset,
}: CmsAssetBrowserProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const initialFilesUploadRef = useRef<File[] | null>(null);
  const [currentPath, setCurrentPath] = useState(ROOT_FOLDER);
  const [searchTerm, setSearchTerm] = useState('');
  const [importSourcePath, setImportSourcePath] = useState('');
  const [partialUploadError, setPartialUploadError] = useState('');
  const [selectedAssetId, setSelectedAssetId] = useState<number | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [assetEditMode, setAssetEditMode] = useState<CmsAssetEditMode>(null);
  const [fileNameDraft, setFileNameDraft] = useState('');
  const [folderPathDraft, setFolderPathDraft] = useState('');
  const [uploadDialogFiles, setUploadDialogFiles] = useState<File[]>([]);
  const [uploadFolderPathDraft, setUploadFolderPathDraft] = useState(ROOT_FOLDER);
  const [expandedFolderPaths, setExpandedFolderPaths] = useState<Set<string>>(
    () => new Set([ROOT_FOLDER]),
  );
  const [uploadDialogExpandedFolderPaths, setUploadDialogExpandedFolderPaths] = useState<Set<string>>(
    () => new Set([ROOT_FOLDER]),
  );
  const handleAssetDeleteStart = useCallback(() => setPartialUploadError(''), []);
  const handleAssetDeleted = useCallback((assetId: number) => {
    setSelectedAssetId(previousAssetId => previousAssetId === assetId ? null : previousAssetId);
  }, []);
  const {
    close: closeDeleteConfirmation,
    confirm: confirmDeleteAsset,
    errorMessage: deleteError,
    isPending: deleteIsPending,
    open: openDeleteConfirmation,
    target: deleteTarget,
  } = useCmsAssetDelete({
    onDeleteStart: handleAssetDeleteStart,
    onDeleted: handleAssetDeleted,
  });
  const contentTypePrefix = assetKind === 'image' ? 'image/' : undefined;
  const assetQueryParams = useMemo(() => ({
    search: searchTerm || undefined,
    contentTypePrefix,
  }), [contentTypePrefix, searchTerm]);
  const assetsQueryKey = buildCmsQueryKeys.allAssets(assetQueryParams);

  const assetsQuery = useQuery({
    queryKey: assetsQueryKey,
    queryFn: ({ signal }) => collectAllCmsAssets(assetQueryParams, signal),
    retry: false,
    ...getCompleteCollectionQueryOptions(queryClient.getQueryState(assetsQueryKey)?.error),
  });

  const uploadMutation = useMutation<CmsUploadMutationResult, unknown, CmsUploadMutationVariables>({
    onMutate: () => setPartialUploadError(''),
    mutationFn: async ({ files, targetFolderPath }: CmsUploadMutationVariables) => {
      const normalizedTargetFolderPath = normalizeAssetPath(targetFolderPath.trim());
      const uploadedAssets: CmsAssetDto[] = [];
      const failedFiles: CmsUploadMutationResult['failedFiles'] = [];
      for (const file of files) {
        const sourceRelativePath = normalizedTargetFolderPath
          ? buildAssetPath(normalizedTargetFolderPath, file.name)
          : undefined;
        try {
          uploadedAssets.push(await uploadCmsAsset(file, {
            sourceRelativePath,
            contentType: file.type || undefined,
          }));
        } catch (error) {
          failedFiles.push({ fileName: file.name, error });
        }
      }

      if (uploadedAssets.length === 0 && failedFiles[0]) throw failedFiles[0].error;
      return { uploadedAssets, failedFiles };
    },
    onSuccess: async ({ uploadedAssets, failedFiles }) => {
      const matchingAssets = uploadedAssets.filter(asset => (
        assetMatchesList(asset, searchTerm, contentTypePrefix)
      ));
      queryClient.setQueryData<CmsAssetDto[]>(
        buildCmsQueryKeys.allAssets(assetQueryParams),
        (current) => {
          const byId = new Map((current ?? []).map(asset => [asset.assetId, asset]));
          matchingAssets.forEach(asset => byId.set(asset.assetId, asset));
          return Array.from(byId.values());
        },
      );
      await queryClient.invalidateQueries({ queryKey: buildCmsQueryKeys.assetsRoot() });
      if (failedFiles.length > 0) {
        setPartialUploadError(
          `${uploadedAssets.length} file(s) uploaded; ${failedFiles.length} failed: ${failedFiles.map(item => item.fileName).join(', ')}`,
        );
      }
      setUploadDialogFiles([]);
      setUploadFolderPathDraft(ROOT_FOLDER);
      if (uploadedAssets[0]) {
        const uploadedFolderPath = getAssetDirectoryPath(uploadedAssets[0]);
        setSelectedAssetId(uploadedAssets[0].assetId);
        setCurrentPath(uploadedFolderPath);
        setExpandedFolderPaths((previousPaths) => {
          const nextPaths = new Set(previousPaths);
          [...getFolderAncestorPaths(uploadedFolderPath), uploadedFolderPath].forEach((path) => nextPaths.add(path));
          return nextPaths;
        });
      }
    },
  });

  const importMutation = useMutation({
    onMutate: () => setPartialUploadError(''),
    mutationFn: importCmsAsset,
    onSuccess: async (asset) => {
      queryClient.setQueryData(buildCmsQueryKeys.asset(asset.assetId), asset);
      await queryClient.invalidateQueries({ queryKey: buildCmsQueryKeys.assetsRoot() });
      setSelectedAssetId(asset.assetId);
      setImportSourcePath('');
    },
  });

  const updateMutation = useMutation({
    onMutate: () => setPartialUploadError(''),
    mutationFn: ({
      assetId,
      requestDto,
    }: {
      assetId: number | string;
      requestDto: UpdateCmsAssetRequestDto;
    }) => updateCmsAsset(assetId, requestDto),
    onSuccess: async (asset) => {
      queryClient.setQueryData(buildCmsQueryKeys.asset(asset.assetId), asset);
      await queryClient.invalidateQueries({ queryKey: buildCmsQueryKeys.assetsRoot() });
      setSelectedAssetId(asset.assetId);
      setCurrentPath(getAssetDirectoryPath(asset));
      setAssetEditMode(null);
      setFileNameDraft('');
      setFolderPathDraft('');
    },
  });

  const allAssets = useMemo(() => assetsQuery.data ?? [], [assetsQuery.data]);
  const visibleAssets = useMemo(
    () => assetKind === 'image' ? allAssets.filter(isImageAsset) : allAssets,
    [allAssets, assetKind],
  );
  const folderPaths = useMemo(() => buildFolderPaths(visibleAssets), [visibleAssets]);
  const folderTreeNodes = useMemo(
    () => buildFolderTreeNodes(folderPaths, expandedFolderPaths),
    [expandedFolderPaths, folderPaths],
  );
  const uploadDialogFolderTreeNodes = useMemo(
    () => buildFolderTreeNodes(folderPaths, uploadDialogExpandedFolderPaths),
    [folderPaths, uploadDialogExpandedFolderPaths],
  );
  const entries = useMemo(
    () => buildFolderEntries(visibleAssets, currentPath, searchTerm),
    [currentPath, searchTerm, visibleAssets],
  );
  const selectedAsset = useMemo(
    () => visibleAssets.find((asset) => asset.assetId === selectedAssetId) ?? null,
    [selectedAssetId, visibleAssets],
  );

  const openUploadTargetDialog = useCallback((files: FileList | File[]) => {
    const selectedFiles = Array.from(files);
    if (selectedFiles.length === 0) return;
    const normalizedCurrentPath = normalizeAssetPath(currentPath);

    setUploadDialogFiles(selectedFiles);
    setUploadFolderPathDraft(normalizedCurrentPath);
    setUploadDialogExpandedFolderPaths((previousPaths) => {
      const nextPaths = new Set(previousPaths);
      [...getFolderAncestorPaths(normalizedCurrentPath), normalizedCurrentPath].forEach((path) => nextPaths.add(path));
      return nextPaths;
    });
  }, [currentPath]);

  useEffect(() => {
    if (!initialFiles?.length || initialFilesUploadRef.current === initialFiles) return;
    initialFilesUploadRef.current = initialFiles;
    openUploadTargetDialog(initialFiles);
  }, [initialFiles, openUploadTargetDialog]);

  const cancelAssetEdit = () => {
    setAssetEditMode(null);
    setFileNameDraft('');
    setFolderPathDraft('');
  };

  useEffect(() => {
    setExpandedFolderPaths((previousPaths) => {
      const nextPaths = new Set(previousPaths);
      getFolderAncestorPaths(currentPath).forEach((folderPath) => nextPaths.add(folderPath));
      return nextPaths;
    });
  }, [currentPath]);

  const selectFolderPath = (folderPath: string) => {
    setCurrentPath(folderPath);
    setExpandedFolderPaths((previousPaths) => {
      const nextPaths = new Set(previousPaths);
      [...getFolderAncestorPaths(folderPath), folderPath].forEach((path) => nextPaths.add(path));
      return nextPaths;
    });
    cancelAssetEdit();
  };

  const toggleFolderExpanded = (folderPath: string) => {
    setExpandedFolderPaths((previousPaths) => {
      const nextPaths = new Set(previousPaths);
      if (nextPaths.has(folderPath)) {
        nextPaths.delete(folderPath);
      } else {
        nextPaths.add(folderPath);
      }

      return nextPaths;
    });
  };

  const selectUploadTargetFolderPath = (folderPath: string) => {
    const normalizedFolderPath = normalizeAssetPath(folderPath);
    setUploadFolderPathDraft(normalizedFolderPath);
    setUploadDialogExpandedFolderPaths((previousPaths) => {
      const nextPaths = new Set(previousPaths);
      [...getFolderAncestorPaths(normalizedFolderPath), normalizedFolderPath].forEach((path) => nextPaths.add(path));
      return nextPaths;
    });
  };

  const toggleUploadTargetFolderExpanded = (folderPath: string) => {
    setUploadDialogExpandedFolderPaths((previousPaths) => {
      const nextPaths = new Set(previousPaths);
      if (nextPaths.has(folderPath)) {
        nextPaths.delete(folderPath);
      } else {
        nextPaths.add(folderPath);
      }

      return nextPaths;
    });
  };

  const closeUploadTargetDialog = () => {
    if (uploadMutation.isPending) return;
    setUploadDialogFiles([]);
    setUploadFolderPathDraft(ROOT_FOLDER);
  };

  const handleUploadTargetSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (uploadDialogFiles.length === 0 || uploadMutation.isPending) return;

    uploadMutation.mutate({
      files: uploadDialogFiles,
      targetFolderPath: uploadFolderPathDraft,
    });
  };

  const startAssetRename = () => {
    if (!selectedAsset) return;
    setAssetEditMode('rename');
    setFileNameDraft(selectedAsset.fileName);
    setFolderPathDraft('');
  };

  const startAssetMove = () => {
    if (!selectedAsset) return;
    setAssetEditMode('move');
    setFolderPathDraft(getAssetDirectoryPath(selectedAsset));
    setFileNameDraft('');
  };

  const handleAssetEditSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedAsset || !assetEditMode) return;

    if (assetEditMode === 'rename') {
      const fileName = fileNameDraft.trim();
      if (!fileName || fileName === selectedAsset.fileName) return;
      updateMutation.mutate({
        assetId: selectedAsset.assetId,
        requestDto: { fileName },
      });
      return;
    }

    const sourceRelativePath = buildAssetPath(folderPathDraft, selectedAsset.fileName);
    if (sourceRelativePath === getAssetDisplayPath(selectedAsset)) return;
    updateMutation.mutate({
      assetId: selectedAsset.assetId,
      requestDto: { sourceRelativePath },
    });
  };

  const uploadError = uploadMutation.error ? getErrorMessage(uploadMutation.error) : '';
  const importError = importMutation.error ? getErrorMessage(importMutation.error) : '';
  const updateError = updateMutation.error ? getErrorMessage(updateMutation.error) : '';
  const listError = assetsQuery.error ? getErrorMessage(assetsQuery.error) : '';
  const selectedAssetDirectoryPath = selectedAsset ? getAssetDirectoryPath(selectedAsset) : ROOT_FOLDER;
  const nextMovePath = selectedAsset ? buildAssetPath(folderPathDraft, selectedAsset.fileName) : '';
  const normalizedUploadFolderPathDraft = normalizeAssetPath(uploadFolderPathDraft.trim());
  const uploadTargetDisplayPath = normalizedUploadFolderPathDraft || ROOT_LABEL;
  const uploadPreviewPaths = uploadDialogFiles.slice(0, 4).map((file) => buildAssetPath(normalizedUploadFolderPathDraft, file.name));
  const canSubmitAssetEdit =
    !!selectedAsset
    && (assetEditMode === 'rename'
      ? !!fileNameDraft.trim() && fileNameDraft.trim() !== selectedAsset.fileName
      : assetEditMode === 'move'
        ? nextMovePath !== getAssetDisplayPath(selectedAsset)
        : false);

  return (
    <div className="space-y-4">
      {assetsQuery.isError && (
        <Alert variant="destructive">
          <AlertTitle>CMS 자산 목록 API를 사용할 수 없습니다.</AlertTitle>
          <AlertDescription>
            {listError} 목록 조회용 `GET /api/v1/admin/cms/assets` 계약이 필요합니다. 업로드하거나 가져온 자산은 이 화면에서 계속 선택할 수 있습니다.
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="파일명 또는 경로 검색"
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            accept={assetKind === 'image' ? 'image/*' : undefined}
            onChange={(event) => {
              if (event.target.files) openUploadTargetDialog(event.target.files);
              event.target.value = '';
            }}
          />
          <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
            {uploadMutation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Upload className="mr-2 h-4 w-4" />
            )}
            업로드
          </Button>
          <Button type="button" variant="outline" onClick={() => void assetsQuery.refetch()}>
            <RefreshCw className="mr-2 h-4 w-4" />
            새로고침
          </Button>
        </div>
      </div>

      <div
        className={`rounded-md border border-dashed p-3 text-sm ${
          dropActive ? 'border-primary bg-primary/5' : 'bg-muted/20 text-muted-foreground'
        }`}
        onDragOver={(event) => {
          event.preventDefault();
          setDropActive(true);
        }}
        onDragLeave={() => setDropActive(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDropActive(false);
          openUploadTargetDialog(event.dataTransfer.files);
        }}
      >
        로컬 파일을 여기에 드래그하면 저장 폴더를 선택한 뒤 CMS 자산으로 업로드합니다.
      </div>

      {(uploadError || partialUploadError || importError || deleteError || updateError) && (
        <Alert variant="destructive">
          <AlertTitle>CMS 자산 작업 실패</AlertTitle>
          <AlertDescription>{uploadError || partialUploadError || importError || deleteError || updateError}</AlertDescription>
        </Alert>
      )}

      <Dialog
        open={uploadDialogFiles.length > 0}
        onOpenChange={(open) => {
          if (!open) closeUploadTargetDialog();
        }}
      >
        <DialogContent className="max-h-[88vh] max-w-[92vw] overflow-hidden sm:max-w-[720px]">
          <form className="space-y-4" onSubmit={handleUploadTargetSubmit}>
            <DialogHeader>
              <DialogTitle>CMS 저장 폴더 선택</DialogTitle>
              <DialogDescription>
                선택한 {uploadDialogFiles.length}개 파일을 저장할 CMS 폴더를 지정합니다.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="space-y-2">
                <Label htmlFor="cms-upload-target-folder-path">저장 폴더 경로</Label>
                <Input
                  id="cms-upload-target-folder-path"
                  value={uploadFolderPathDraft}
                  onChange={(event) => setUploadFolderPathDraft(event.target.value)}
                  placeholder={ROOT_LABEL}
                  disabled={uploadMutation.isPending}
                />
                <p className="break-all text-xs text-muted-foreground">/{uploadTargetDisplayPath}</p>
                <div className="rounded-md border">
                  <div className="border-b px-3 py-2 text-sm font-medium">폴더</div>
                  <ScrollArea className="h-[240px]">
                    <div className="space-y-1 p-2">
                      {uploadDialogFolderTreeNodes.map((folderNode) => {
                        const active = folderNode.path === normalizedUploadFolderPathDraft;
                        const expanded = uploadDialogExpandedFolderPaths.has(folderNode.path);

                        return (
                          <div
                            key={folderNode.path || 'upload-root'}
                            className={`flex h-8 items-center rounded-md pr-2 ${
                              active ? 'bg-secondary' : 'hover:bg-muted/50'
                            }`}
                            style={{ paddingLeft: `${4 + folderNode.depth * 14}px` }}
                          >
                            <button
                              type="button"
                              aria-label={`${folderNode.name} 폴더 ${expanded ? '접기' : '펼치기'}`}
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-background/80 disabled:opacity-30"
                              disabled={!folderNode.hasChildren || uploadMutation.isPending}
                              onClick={() => toggleUploadTargetFolderExpanded(folderNode.path)}
                            >
                              {folderNode.hasChildren ? (
                                expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />
                              ) : (
                                <span className="h-4 w-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              className="flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-1 text-left text-sm disabled:opacity-60"
                              disabled={uploadMutation.isPending}
                              onClick={() => selectUploadTargetFolderPath(folderNode.path)}
                            >
                              {active ? <FolderOpen className="h-4 w-4 shrink-0" /> : <Folder className="h-4 w-4 shrink-0" />}
                              <span className="truncate">{folderNode.name}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </ScrollArea>
                </div>
              </div>

              <div className="space-y-2">
                <Label>업로드 파일</Label>
                <div className="rounded-md border">
                  <ScrollArea className="h-[305px]">
                    <div className="divide-y">
                      {uploadDialogFiles.map((file, index) => (
                        <div key={`${file.name}-${file.size}-${index}`} className="flex min-w-0 items-center gap-2 px-3 py-2 text-sm">
                          <File className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{file.name}</span>
                            <span className="block text-xs text-muted-foreground">{formatBytes(file.size)}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </div>
              </div>
            </div>

            <div className="space-y-1 rounded-md bg-muted/40 p-3 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">저장될 경로</p>
              {uploadPreviewPaths.map((path) => (
                <p key={path} className="break-all">/{path}</p>
              ))}
              {uploadDialogFiles.length > uploadPreviewPaths.length && (
                <p>외 {uploadDialogFiles.length - uploadPreviewPaths.length}개 파일</p>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={uploadMutation.isPending}
                onClick={closeUploadTargetDialog}
              >
                취소
              </Button>
              <Button type="submit" disabled={uploadDialogFiles.length === 0 || uploadMutation.isPending}>
                {uploadMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                업로드
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) closeDeleteConfirmation();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>CMS 자산을 영구 삭제할까요?</AlertDialogTitle>
            <AlertDialogDescription>
              삭제하면 CMS 자산 정보와 저장된 파일 본문이 함께 제거되며 복구할 수 없습니다.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {deleteTarget && (
            <dl className="space-y-2 rounded-md border bg-muted/30 p-3 text-sm">
              <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2">
                <dt className="text-muted-foreground">파일명</dt>
                <dd className="break-all font-medium">{deleteTarget.fileName}</dd>
              </div>
              <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2">
                <dt className="text-muted-foreground">경로</dt>
                <dd className="break-all">/{getAssetDisplayPath(deleteTarget)}</dd>
              </div>
              <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2">
                <dt className="text-muted-foreground">Asset ID</dt>
                <dd>#{deleteTarget.assetId}</dd>
              </div>
            </dl>
          )}

          {deleteError && (
            <Alert variant="destructive">
              <AlertTitle>CMS 자산 삭제 실패</AlertTitle>
              <AlertDescription>{deleteError}</AlertDescription>
            </Alert>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteIsPending}>
              취소
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={!deleteTarget || deleteIsPending}
              onClick={(event) => {
                event.preventDefault();
                confirmDeleteAsset();
              }}
            >
              {deleteIsPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {deleteIsPending
                ? '삭제 중...'
                : deleteError
                  ? '삭제 다시 시도'
                  : '영구 삭제'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="grid gap-4 lg:min-h-[560px] lg:grid-cols-[220px_minmax(0,1fr)_360px]">
        <div className="rounded-md border">
          <div className="border-b px-3 py-2 text-sm font-medium">폴더</div>
          <ScrollArea className="h-[min(52dvh,520px)] min-h-[220px]">
            <div className="space-y-1 p-2">
              {folderTreeNodes.map((folderNode) => {
                const active = folderNode.path === currentPath;
                const expanded = expandedFolderPaths.has(folderNode.path);

                return (
                  <div
                    key={folderNode.path || 'root'}
                    className={`flex h-8 items-center rounded-md pr-2 ${
                      active ? 'bg-secondary' : 'hover:bg-muted/50'
                    }`}
                    style={{ paddingLeft: `${4 + folderNode.depth * 14}px` }}
                  >
                    <button
                      type="button"
                      aria-label={`${folderNode.name} 폴더 ${expanded ? '접기' : '펼치기'}`}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-background/80 disabled:opacity-30"
                      disabled={!folderNode.hasChildren}
                      onClick={() => toggleFolderExpanded(folderNode.path)}
                    >
                      {folderNode.hasChildren ? (
                        expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />
                      ) : (
                        <span className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      className="flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-1 text-left text-sm"
                      onClick={() => selectFolderPath(folderNode.path)}
                    >
                      {active ? <FolderOpen className="h-4 w-4 shrink-0" /> : <Folder className="h-4 w-4 shrink-0" />}
                      <span className="truncate">{folderNode.name}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        </div>

        <div className="rounded-md border">
          <div className="flex items-center justify-between gap-3 border-b px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                /{currentPath || ROOT_LABEL}
              </p>
              <p className="text-xs text-muted-foreground">{entries.length}개 항목</p>
            </div>
          </div>
          <ScrollArea className="h-[min(52dvh,520px)] min-h-[220px]">
            <div className={mode === 'manage' ? 'md:divide-y' : 'divide-y'}>
              {assetsQuery.isLoading && allAssets.length === 0 && (
                <div className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  CMS 자산을 불러오는 중입니다.
                </div>
              )}
              {!assetsQuery.isLoading && entries.length === 0 && (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  표시할 자산이 없습니다.
                </div>
              )}
              {entries.map((entry) => {
                if (entry.type === 'folder') {
                  return (
                    <button
                      key={entry.path}
                      type="button"
                      className="hidden w-full items-center gap-3 px-3 py-3 text-left hover:bg-muted/50 md:flex"
                      onClick={() => selectFolderPath(entry.path)}
                    >
                      <Folder className="h-5 w-5 text-primary" />
                      <span className="truncate text-sm font-medium">{entry.name}</span>
                    </button>
                  );
                }

                const asset = entry.asset;
                const selected = asset.assetId === selectedAssetId;

                return (
                  <button
                    key={asset.assetId}
                    type="button"
                    className={`hidden w-full grid-cols-[minmax(0,1fr)_88px_76px] items-center gap-3 px-3 py-3 text-left hover:bg-muted/50 md:grid ${
                      selected ? 'bg-primary/10' : ''
                    }`}
                    onClick={() => {
                      setSelectedAssetId(asset.assetId);
                      cancelAssetEdit();
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {renderAssetIcon(asset)}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{asset.fileName}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {getAssetDisplayPath(asset)}
                        </span>
                      </span>
                    </span>
                    <span className="text-xs text-muted-foreground">{formatBytes(asset.sizeBytes)}</span>
                    <span className="text-xs text-muted-foreground">#{asset.assetId}</span>
                  </button>
                );
              })}
              {entries.map((entry) => {
                if (entry.type === 'folder') {
                  return (
                    <div
                      key={`mobile-${entry.path}`}
                      className={mode === 'manage' ? 'md:hidden' : 'p-2 md:hidden'}
                    >
                      <MobileExpandableListItem
                        density={mode === 'manage' ? 'compact' : 'standard'}
                        itemValue={`folder-${entry.path || 'root'}`}
                        triggerLabel={`${entry.name} folder details`}
                        summary={(
                          <div className="flex min-w-0 items-center gap-2">
                            <Folder className="h-4 w-4 shrink-0 text-primary" />
                            <p className="truncate font-medium">{entry.name}</p>
                          </div>
                        )}
                        details={(
                          <dl className="grid gap-3 text-sm">
                            <div>
                              <dt className="text-xs text-muted-foreground">Path</dt>
                              <dd className="mt-1 break-all font-mono text-xs">/{entry.path || ROOT_LABEL}</dd>
                            </div>
                          </dl>
                        )}
                      >
                        <div className="flex justify-end border-t pt-3">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-9 w-9"
                            aria-label={`Open ${entry.name} folder`}
                            title="Open folder"
                            onClick={() => selectFolderPath(entry.path)}
                          >
                            <FolderOpen className="h-4 w-4" />
                          </Button>
                        </div>
                      </MobileExpandableListItem>
                    </div>
                  );
                }

                const asset = entry.asset;
                const selected = asset.assetId === selectedAssetId;

                return (
                  <div
                    key={`mobile-${asset.assetId}`}
                    className={mode === 'manage' ? 'md:hidden' : 'p-2 md:hidden'}
                  >
                    <MobileExpandableListItem
                      density={mode === 'manage' ? 'compact' : 'standard'}
                      itemValue={`asset-${asset.assetId}`}
                      triggerLabel={`${asset.fileName} details`}
                      summary={(
                        <div className="flex min-w-0 items-center gap-2">
                          {renderAssetIcon(asset)}
                          <p className="truncate font-medium">{asset.fileName}</p>
                          {selected && <span className="text-xs text-muted-foreground">Selected</span>}
                        </div>
                      )}
                      details={(
                        <dl className="grid gap-3 text-sm">
                          <div>
                            <dt className="text-xs text-muted-foreground">Path</dt>
                            <dd className="mt-1 break-all font-mono text-xs">{getAssetDisplayPath(asset)}</dd>
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <dt className="text-xs text-muted-foreground">Size</dt>
                            <dd>{formatBytes(asset.sizeBytes)}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">Content type</dt>
                            <dd className="mt-1 break-all text-xs">{asset.contentType}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">Asset ID</dt>
                            <dd className="mt-1 break-all font-mono text-xs">#{asset.assetId}</dd>
                          </div>
                        </dl>
                      )}
                    >
                      <div className="flex justify-end border-t pt-3">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-9 w-9"
                          aria-label={`Select ${asset.fileName}`}
                          title="Select asset"
                          onClick={() => {
                            setSelectedAssetId(asset.assetId);
                            cancelAssetEdit();
                          }}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </div>
                    </MobileExpandableListItem>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        </div>

        <div className="rounded-md border">
          <div className="border-b px-3 py-2">
            <p className="text-sm font-medium">미리보기</p>
            <p className="text-xs text-muted-foreground">선택 자산을 확인하고 콘텐츠에 연결합니다.</p>
          </div>
          <ScrollArea className="h-[min(52dvh,520px)] min-h-[220px]">
            <div className="space-y-4 p-3">
              <CmsAssetPreview asset={selectedAsset} />

              <div className="sticky bottom-0 z-10 -mx-3 flex flex-wrap gap-2 border-y bg-background/95 px-3 py-3 shadow-[0_-8px_16px_-16px_rgba(15,23,42,0.6)] backdrop-blur supports-[backdrop-filter]:bg-background/85">
                {mode === 'select' && (
                  <Button
                    type="button"
                    disabled={!selectedAsset || (assetKind === 'image' && selectedAsset ? !isImageAsset(selectedAsset) : false)}
                    onClick={() => selectedAsset && onSelectAsset?.(selectedAsset)}
                  >
                    선택
                  </Button>
                )}
                {mode === 'manage' && (
                  <>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={!selectedAsset || deleteIsPending || updateMutation.isPending}
                      onClick={() => selectedAsset && openDeleteConfirmation(selectedAsset)}
                    >
                      {deleteIsPending ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="mr-2 h-4 w-4" />
                      )}
                      삭제
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!selectedAsset || updateMutation.isPending}
                      onClick={startAssetRename}
                    >
                      <Pencil className="mr-2 h-4 w-4" />
                      이름 변경
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!selectedAsset || updateMutation.isPending}
                      onClick={startAssetMove}
                    >
                      <Move className="mr-2 h-4 w-4" />
                      폴더 이동
                    </Button>
                  </>
                )}
              </div>

              {mode === 'manage' && assetEditMode && selectedAsset && (
                <form className="space-y-3 rounded-md border p-3" onSubmit={handleAssetEditSubmit}>
                  {assetEditMode === 'rename' ? (
                    <div className="space-y-2">
                      <Label htmlFor="cms-asset-file-name">파일명</Label>
                      <Input
                        id="cms-asset-file-name"
                        value={fileNameDraft}
                        onChange={(event) => setFileNameDraft(event.target.value)}
                        placeholder={selectedAsset.fileName}
                      />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Label htmlFor="cms-asset-folder-path">폴더 경로</Label>
                      <Input
                        id="cms-asset-folder-path"
                        value={folderPathDraft}
                        onChange={(event) => setFolderPathDraft(event.target.value)}
                        placeholder={selectedAssetDirectoryPath || ROOT_LABEL}
                      />
                      <p className="break-all text-xs text-muted-foreground">
                        /{nextMovePath || selectedAsset.fileName}
                      </p>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" disabled={!canSubmitAssetEdit || updateMutation.isPending}>
                      {updateMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      저장
                    </Button>
                    <Button type="button" variant="outline" onClick={cancelAssetEdit}>
                      취소
                    </Button>
                  </div>
                </form>
              )}

              <div className="space-y-2 border-t pt-4">
                <Label htmlFor="cms-import-source-path">참조 스토리지 경로 가져오기</Label>
                <div className="flex gap-2">
                  <Input
                    id="cms-import-source-path"
                    value={importSourcePath}
                    onChange={(event) => setImportSourcePath(event.target.value)}
                    placeholder="member-photos/public/profile.jpg"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!importSourcePath.trim() || importMutation.isPending}
                    onClick={() => importMutation.mutate({ sourceRelativePath: importSourcePath.trim() })}
                  >
                    {importMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    가져오기
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  서버 참조 스토리지에 이미 있는 파일을 CMS 자산으로 가져올 때 사용합니다.
                </p>
              </div>
            </div>
          </ScrollArea>
        </div>
      </div>
    </div>
  );
}
