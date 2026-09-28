import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { AdminParameterProfile } from '@/components/pages/admin/AdminParameterProfile';

afterEach(cleanup);

it('renders saved parameter labels and exact literals without transport markers or JSON', () => {
  const { container } = render(<AdminParameterProfile value={{
    contract: 'lab_parameter_dictionary_v2', alloyType: 'aluminum',
    parameters: [
      { inputName: 'COOLRATE', parameterLabel: 'Cooling rate', value: '-2.500D+01' },
      { inputName: 'CUSTOM', parameterLabel: 'Custom value', value: 'a`b<script>no</script>' },
      { inputName: 'DEFAULT', parameterLabel: 'Unspecified value', value: null },
      { inputName: 'EMPTY', parameterLabel: 'Empty value', value: '' },
    ],
  }} />);
  expect(screen.getByText('-2.500D+01')).toBeTruthy();
  expect(screen.getByText('a`b<script>no</script>')).toBeTruthy();
  expect(screen.getByText('Not specified')).toBeTruthy();
  expect(container.querySelectorAll('li').length).toBeGreaterThan(4);
  expect(container.querySelector('pre, script')).toBeNull();
  expect(container.textContent).not.toContain('lab_parameter_dictionary_v2');
  expect(container.textContent).not.toContain('"inputName"');
});

it('keeps nested legacy composition, arrays, zero and false readable', () => {
  render(<AdminParameterProfile value={{ solvent: 'Al', solutes: { Si: 0.07 }, process: { enabled: false, steps: [0, 10] } }} />);
  for (const value of ['Al', '0.07', 'false', '0', '10']) expect(screen.getByText(value)).toBeTruthy();
});

it('shows an explicit empty profile without substituting another snapshot', () => {
  render(<AdminParameterProfile value={null} />);
  expect(screen.getByText('No saved values are available.')).toBeTruthy();
});
