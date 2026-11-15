import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VtkScalarBarSettingsPanel } from '@/components/simulation/viewer/VtkScalarBarSettingsPanel';
import { DEFAULT_VTK_SCALAR_BAR_TEXT_SETTINGS } from '@/components/simulation/viewer/vtkColorMaps';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('opens settings from the toolbar and preserves editing, reset and dismissal', () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  const onSettingsChange = vi.fn();
  const { container } = render(<VtkScalarBarSettingsPanel automaticColor="#000000"
    settings={DEFAULT_VTK_SCALAR_BAR_TEXT_SETTINGS} onSettingsChange={onSettingsChange} />);
  const trigger = container.querySelector<HTMLButtonElement>('[data-vtk-scalar-bar-settings-trigger]')!;
  fireEvent.click(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByRole('dialog')).toBeTruthy();
  expect(screen.getByRole('dialog').parentElement).toBe(document.body);
  expect(screen.getByRole('dialog').style.position).toBe('fixed');
  const colors = screen.getByRole('dialog').querySelectorAll('input[type="color"]');
  fireEvent.change(colors[0], { target: { value: '#ff3300' } });
  expect(onSettingsChange).toHaveBeenLastCalledWith({ ...DEFAULT_VTK_SCALAR_BAR_TEXT_SETTINGS, fieldNameFontColor: '#ff3300' });
  fireEvent.change(colors[1], { target: { value: '#0033ff' } });
  expect(onSettingsChange).toHaveBeenLastCalledWith({ ...DEFAULT_VTK_SCALAR_BAR_TEXT_SETTINGS, valueFontColor: '#0033ff' });
  fireEvent.click(screen.getByRole('button', { name: /Reset text style|텍스트 설정 초기화/ }));
  expect(onSettingsChange).toHaveBeenLastCalledWith(DEFAULT_VTK_SCALAR_BAR_TEXT_SETTINGS);
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(trigger);
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole('dialog')).toBeNull();
});
