import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it, vi } from 'vitest';
import { LeaveRequestForm } from '../../features/leave/leave-request-form';
import en from '../../messages/en.json';

afterEach(cleanup);

it('does not send half-day values after switching to a full-day-only type', async () => {
  const kind = { id: 'half', name: 'Annual leave', code: 'AL', accrual: 'YEARLY' as const, accrualDays: 12, allowHalfDay: true, requiresHrApproval: false, active: true, createdAt: '', updatedAt: '' };
  const submit = vi.fn();
  render(<NextIntlClientProvider locale="en" messages={en}>
    <LeaveRequestForm types={[kind, { ...kind, id: 'full', name: 'Personal leave', allowHalfDay: false }]} saving={false} onSubmit={submit} />
  </NextIntlClientProvider>);

  const user = userEvent.setup();
  await user.selectOptions(screen.getByLabelText('Leave type'), 'half');
  fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-12-22' } });
  fireEvent.change(screen.getByLabelText('End date (optional)'), { target: { value: '2026-12-23' } });
  await user.selectOptions(screen.getByLabelText('End day part'), 'FIRST_HALF');
  await user.selectOptions(screen.getByLabelText('Leave type'), 'full');
  expect(screen.queryByLabelText('End day part')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Submit request' }));
  expect(submit).toHaveBeenCalledWith({ leaveTypeId: 'full', startDate: '2026-12-22', endDate: '2026-12-23' });
});
