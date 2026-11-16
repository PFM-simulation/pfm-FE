'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { fetchComparisonImage, type ComparisonImage, type LiteratureImageTransform } from '@/lib/api/literatureComparison';
import { getAuthSessionEpoch } from '@/lib/authSessionEvents';
import { imageCropFromDrag, imageDisplayGeometry, isValidImageCrop, ORIGINAL_IMAGE_TRANSFORM } from './literatureImageTransform';

/** Protected images are revoked on close/change. Only SVG viewport transforms affect their appearance. */
export function LiteratureImageView({ image, view, label, disabled, onChange }: {
  image: ComparisonImage;
  view: LiteratureImageTransform;
  label: string;
  disabled: boolean;
  onChange: (view: LiteratureImageTransform) => void;
}) {
  const { language } = useOptionalLanguage();
  const english = language === 'en';
  const clipId = useId().replace(/:/g, '');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [showOriginal, setShowOriginal] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const [dragCrop, setDragCrop] = useState<typeof view.crop | null>(null);
  const [cropInputs, setCropInputs] = useState(['0', '0', '100', '100']);

  useEffect(() => {
    const controller = new AbortController();
    const epoch = getAuthSessionEpoch();
    let objectUrl: string | null = null;
    setImageUrl(null);
    setError(null);
    void fetchComparisonImage(image, controller.signal).then(blob => {
      if (controller.signal.aborted || getAuthSessionEpoch() !== epoch) return;
      objectUrl = URL.createObjectURL(blob);
      setImageUrl(objectUrl);
    }).catch(cause => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Reload the original image.');
    });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [image, retry]);

  useEffect(() => {
    setCropInputs([view.crop.x, view.crop.y, view.crop.width, view.crop.height].map(value => String(Number((value * 100).toFixed(5)))));
  }, [view.crop]);

  const display = showOriginal ? ORIGINAL_IMAGE_TRANSFORM : view;
  const geometry = imageDisplayGeometry(image.width, image.height, display);
  const numericCrop = { x: Number(cropInputs[0]) / 100, y: Number(cropInputs[1]) / 100,
    width: Number(cropInputs[2]) / 100, height: Number(cropInputs[3]) / 100 };
  const cropValid = cropInputs.every(value => value.trim() !== '') && isValidImageCrop(numericCrop);

  const pointerPosition = (event: React.PointerEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) / bounds.width, y: (event.clientY - bounds.top) / bounds.height };
  };

  return <section aria-label={label} className="min-w-0 space-y-3 rounded-lg border p-3">
    <h3 className="font-semibold">{label}</h3>
    {error ? <div role="alert" className="space-y-2 text-sm"><p>{error}</p><Button variant="outline" onClick={() => setRetry(value => value + 1)}>{english ? 'Reload image' : '이미지 다시 확인'}</Button></div>
      : !imageUrl ? <p role="status" className="text-sm">{english ? 'Loading original image…' : '원본 이미지 확인 중…'}</p>
      : <div className="max-h-[32rem] overflow-auto rounded border bg-slate-100" data-testid="literature-image-viewport">
        <svg role="img" aria-label={`${label} ${english ? 'image' : '이미지'}`} viewBox={`0 0 ${geometry.width} ${geometry.height}`}
          style={{ width: `${display.zoom * 100}%`, maxWidth: 'none', display: 'block' }}>
          <defs><clipPath id={clipId}><rect width={geometry.width} height={geometry.height} /></clipPath></defs>
          <g clipPath={`url(#${clipId})`}><g transform={geometry.rotationTransform}><g transform={geometry.cropTransform}>
            <image href={imageUrl} width={image.width} height={image.height} />
          </g></g></g>
        </svg>
      </div>}

    <fieldset disabled={disabled} className="min-w-0 space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" aria-pressed={showOriginal} onClick={() => setShowOriginal(value => !value)}>
          {showOriginal ? (english ? 'Show aligned view' : '정렬 보기') : (english ? 'Show original' : '원본 보기')}
        </Button>
        <Button size="sm" variant="outline" onClick={() => { setShowOriginal(false); onChange({ ...view, rotation: ((view.rotation + 90) % 360) as LiteratureImageTransform['rotation'] }); }}>
          {english ? 'Rotate 90°' : '90° 회전'}
        </Button>
        <Button size="sm" variant="outline" onClick={() => { setShowOriginal(false); onChange(structuredClone(ORIGINAL_IMAGE_TRANSFORM)); }}>
          {english ? 'Reset alignment' : '정렬 초기화'}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{english ? `Rotation ${view.rotation}° · Original ${image.width} × ${image.height} px` : `회전 ${view.rotation}° · 원본 ${image.width} × ${image.height} px`}</p>
      <label className="block text-sm">{english ? 'Display zoom' : '화면 확대'} · {view.zoom.toFixed(1)}×
        <input aria-label={`${label} ${english ? 'display zoom' : '화면 확대'}`} className="mt-2 block w-full" type="range" min="1" max="4" step="0.1" value={view.zoom}
          onChange={event => { setShowOriginal(false); onChange({ ...view, zoom: Number(event.target.value) }); }} />
      </label>
      <details className="min-w-0 text-sm"><summary className="cursor-pointer">{english ? 'Select region from original' : '원본에서 비교 영역 선택'}</summary>
        <p className="my-2 text-xs">{english ? 'Drag on the original or enter percentages. Rotation is applied after this region is selected.' : '원본 위에서 드래그하거나 백분율을 입력하세요. 선택한 원본 영역에 회전을 적용합니다.'}</p>
        {imageUrl && <>
          <Button size="sm" variant="outline" aria-pressed={selecting} onClick={() => { setSelecting(value => !value); dragStart.current = null; setDragCrop(null); }}>
            {selecting ? (english ? 'Finish region selection' : '영역 선택 마침') : (english ? 'Drag to select region' : '드래그로 영역 선택')}
          </Button>
          <svg role="img" aria-label={`${label} ${english ? 'original region selector' : '원본 영역 선택'}`}
            viewBox={`0 0 ${image.width} ${image.height}`} className="my-2 block w-full rounded border bg-slate-100"
            style={{ touchAction: selecting ? 'none' : 'auto', cursor: selecting ? 'crosshair' : 'default' }}
            onPointerDown={event => {
              if (!selecting || disabled) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              dragStart.current = pointerPosition(event);
              setDragCrop(null);
            }}
            onPointerMove={event => { if (dragStart.current && selecting) setDragCrop(imageCropFromDrag(dragStart.current, pointerPosition(event))); }}
            onPointerUp={event => {
              if (!dragStart.current || disabled) return;
              const crop = imageCropFromDrag(dragStart.current, pointerPosition(event));
              dragStart.current = null;
              setDragCrop(null);
              if (crop) { setShowOriginal(false); onChange({ ...view, crop }); }
            }}
            onPointerCancel={() => { dragStart.current = null; setDragCrop(null); }}>
            <image href={imageUrl} width={image.width} height={image.height} />
            <rect x={(dragCrop ?? view.crop).x * image.width} y={(dragCrop ?? view.crop).y * image.height}
              width={(dragCrop ?? view.crop).width * image.width} height={(dragCrop ?? view.crop).height * image.height}
              fill="rgba(14,165,233,0.12)" stroke="#0284c7" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
        </>}
        <div className="grid grid-cols-2 gap-2">
          {(english ? ['Left (%)', 'Top (%)', 'Width (%)', 'Height (%)'] : ['왼쪽 (%)', '위쪽 (%)', '너비 (%)', '높이 (%)']).map((title, index) =>
            <label key={title} className="min-w-0 text-xs">{title}<input aria-label={`${label} ${title}`} className="mt-1 h-10 w-full min-w-0 rounded border px-2" type="number" min="0" max="100" step="0.1" value={cropInputs[index]}
              onChange={event => setCropInputs(previous => previous.map((value, position) => index === position ? event.target.value : value))} /></label>)}
        </div>
        {!cropValid && <p role="alert" className="mt-2 text-xs">{english ? 'Keep a positive region inside the original image.' : '원본 범위 안에서 너비와 높이가 있는 영역을 선택하세요.'}</p>}
        <Button className="mt-2" size="sm" disabled={!cropValid} onClick={() => { setShowOriginal(false); onChange({ ...view, crop: numericCrop }); }}>{english ? 'Apply region' : '영역 적용'}</Button>
      </details>
    </fieldset>
    <p className="text-xs text-muted-foreground">{english ? 'Display alignment preserves the original. Zoom does not calibrate physical scale.' : '표시 정렬은 원본을 보존합니다. 화면 확대는 물리 축척 보정을 뜻하지 않습니다.'}</p>
  </section>;
}
