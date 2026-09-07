import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VtkScalarBarSettingsPanel } from '@/components/simulation/viewer/VtkScalarBarSettingsPanel';
import { DEFAULT_VTK_SCALAR_BAR_TEXT_SETTINGS } from '@/components/simulation/viewer/vtkColorMaps';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('anchors settings to the right of the legend and preserves the settings panel', () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  const { container } = render(<VtkScalarBarSettingsPanel automaticColor="#000000" horizontalPlacement="left"
    verticalAlignment="bottom" settings={DEFAULT_VTK_SCALAR_BAR_TEXT_SETTINGS} onSettingsChange={vi.fn()} />);
  const trigger = container.querySelector<HTMLButtonElement>('[data-vtk-scalar-bar-settings-trigger]')!;
  expect(trigger.classList.contains('left-full')).toBe(true);
  expect(trigger.classList.contains('top-1/2')).toBe(true);
  expect(trigger.classList.contains('top-full')).toBe(false);
  fireEvent.click(trigger);
  expect(screen.getByRole('dialog')).toBeTruthy();
  expect(screen.getByRole('dialog').parentElement).toBe(document.body);
  expect(screen.getByRole('dialog').style.position).toBe('fixed');
});
