import React from 'react';
import { Upload } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface FilePickerButtonProps {
  id: string;
  accept?: string;
  multiple?: boolean;
  required?: boolean;
  buttonText?: string;
  className?: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
}

export const FilePickerButton = React.forwardRef<HTMLInputElement, FilePickerButtonProps>(
  (
    {
      id,
      accept,
      multiple = false,
      required = false,
      buttonText = '파일 선택',
      className,
      onChange,
    },
    ref,
  ) => {
    const inputRef = React.useRef<HTMLInputElement | null>(null);

    const setRefs = (node: HTMLInputElement | null) => {
      inputRef.current = node;
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    };

    return (
      <>
        <Input
          ref={setRefs}
          id={id}
          type="file"
          accept={accept}
          multiple={multiple}
          required={required}
          className="sr-only"
          onChange={onChange}
        />
        <Button
          type="button"
          variant="outline"
          className={className}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="mr-2 h-4 w-4" />
          {buttonText}
        </Button>
      </>
    );
  },
);

FilePickerButton.displayName = 'FilePickerButton';
