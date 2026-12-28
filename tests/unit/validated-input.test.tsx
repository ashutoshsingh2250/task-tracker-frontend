import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it, vi } from 'vitest';
import { RecurrenceInput, ValidatedInput } from '../../components/validated-input';
import en from '../../messages/en.json';
import { useState } from 'react';

afterEach(cleanup);

function Fields() {
  const [rule, setRule] = useState('');
  return <>
    <ValidatedInput aria-label="Minutes" type="number" min={1} max={1440} required />
    <details><summary>Options</summary><RecurrenceInput value={rule} onChange={setRule} /></details>
  </>;
}

it('blocks invalid values and reveals the first error inside collapsed options', async () => {
  const user = userEvent.setup();
  const submit = vi.fn();
  render(<NextIntlClientProvider locale="en" messages={en}>
    <form onSubmit={(event) => { event.preventDefault(); submit(); }}><Fields /><button>Save</button></form>
  </NextIntlClientProvider>);
  const minutes = screen.getByRole('spinbutton');
  const save = screen.getByRole('button', { name: 'Save' });
  await user.type(minutes, '1441');
  await user.click(save);
  expect(minutes).toHaveFocus();
  expect(minutes).toHaveAccessibleDescription(/1440/);
  await user.clear(minutes);
  await user.type(minutes, '90');
  await user.click(screen.getByText('Options'));
  const rule = screen.getByRole('textbox');
  await user.type(rule, 'bad');
  await user.click(screen.getByText('Options'));
  await user.click(save);
  expect(rule).toHaveFocus();
  expect(rule).toHaveAccessibleDescription(en.Tasks.recurrenceFormatError);
  expect(submit).not.toHaveBeenCalled();
  await user.clear(rule);
  await user.type(rule, 'FREQ=DAILY');
  await user.click(save);
  expect(submit).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('alert')).toBeNull();
});

it('keeps hints linked and rejects blank text and malformed international numbers until corrected', async () => {
  const user = userEvent.setup();
  const submit = vi.fn();
  render(<NextIntlClientProvider locale="en" messages={en}>
    <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <span id="hint">Public name</span>
      <ValidatedInput type="text" required aria-label="Name" aria-describedby="hint" />
      <ValidatedInput type="tel" aria-label="Phone" pattern="[+][1-9][0-9]{1,14}" />
      <button>Save</button>
    </form>
  </NextIntlClientProvider>);
  const name = screen.getByLabelText('Name');
  const phone = screen.getByLabelText('Phone');
  await user.type(name, '   ');
  await user.type(phone, '123');
  await user.click(screen.getByText('Save'));
  expect(name).toHaveAccessibleDescription('Public name ' + en.Controls.required);
  expect(phone).toHaveAccessibleDescription(en.Controls.phoneFormat);
  expect(submit).not.toHaveBeenCalled();
  await user.type(name, 'Ravi');
  await user.clear(phone);
  await user.type(phone, '+919876543210');
  await user.click(screen.getByText('Save'));
  expect(name).toHaveAccessibleDescription('Public name');
  expect(submit).toHaveBeenCalledOnce();
});
