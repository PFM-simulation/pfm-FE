'use client';

import React from 'react';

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

interface FileUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  label: string;
  accept?: string;
  multiple?: boolean;
  isUploading?: boolean;
  error?: string;
  onConfirm: (files: File[]) => void;
  confirmLabel?: string;
  cancelLabel?: string;
}

export function FileUploadDialog({
  open,
  onOpenChange,
  title,
  description,
  label,
  accept,
  multiple = false,
  isUploading = false,
  error,
  onConfirm,
  confirmLabel = '업로드',
  cancelLabel = '취소',
}: FileUploadDialogProps) {
  const inputId = React.useId();
  const [selectedFiles, setSelectedFiles] = React.useState<File[]>([]);

  React.useEffect(() => {
    if (!open) setSelectedFiles([]);
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onConfirm(selectedFiles);
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && (
              <DialogDescription>
                {description}
              </DialogDescription>
            )}
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor={inputId}>{label}</Label>
            <Input
              id={inputId}
              type="file"
              accept={accept}
              multiple={multiple}
              disabled={isUploading}
              onChange={(event) => {
                setSelectedFiles(Array.from(event.target.files ?? []));
              }}
            />
            {selectedFiles.length > 0 && (
              <ul className="space-y-1 text-sm text-muted-foreground">
                {selectedFiles.map((file) => (
                  <li key={`${file.name}-${file.size}-${file.lastModified}`} className="truncate">
                    {file.name}
                  </li>
                ))}
              </ul>
            )}
            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isUploading}
              onClick={() => onOpenChange(false)}
            >
              {cancelLabel}
            </Button>
            <Button type="submit" disabled={selectedFiles.length === 0 || isUploading}>
              {isUploading ? '업로드 중...' : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
