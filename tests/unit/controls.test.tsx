import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from '../../components/button';
import { CommandPalette, DropdownMenu, SegmentedControl } from '../../components/choice-controls';
import { Input } from '../../components/form-controls';
import { ConfirmDialog, Dialog } from '../../components/overlay';
import { Pagination, TableFrame } from '../../components/page-surface';

afterEach(cleanup);

function DialogHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Return here</button>
      {open && <Dialog titleId="sample-title" onClose={() => setOpen(false)}><h2 id="sample-title">Sample</h2><button type="button">Inside</button></Dialog>}
    </>
  );
}

describe('shared controls', () => {
  it('keeps submit type while a pending button ignores duplicate clicks', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button type="submit" variant="primary" pending onClick={onClick}>Save</Button>);
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('type', 'submit');
    expect(button).toHaveClass('bg-primary', 'text-on-primary');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('submits a native form once and links a field error', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Input id="task-title" label="Task title" name="title" error="Enter a title" />
        <Button type="submit" variant="primary">Add task</Button>
      </form>,
    );
    const field = screen.getByLabelText('Task title');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAttribute('aria-describedby', 'task-title-error');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a title');
    await user.click(screen.getByRole('button', { name: 'Add task' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('returns focus and blocks dismissal while a dialog is pending', async () => {
    const user = userEvent.setup();
    render(<DialogHarness />);
    await user.click(screen.getByRole('button', { name: 'Return here' }));
    expect(screen.getByRole('dialog', { name: 'Sample' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Inside' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Return here' })).toHaveFocus();

    const onClose = vi.fn();
    render(<Dialog titleId="pending-title" pending onClose={onClose}><h2 id="pending-title">Pending</h2><button type="button">Stay</button></Dialog>);
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Pending' })).toBeInTheDocument();
  });

  it('names the destructive confirm action and keeps the table header sticky', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<ConfirmDialog titleId="confirm-title" title="Deactivate Asha" confirmLabel="Deactivate Asha" cancelLabel="Cancel" destructive onConfirm={onConfirm} onClose={() => undefined} />);
    await user.click(screen.getByRole('button', { name: 'Deactivate Asha' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    render(
      <TableFrame label="Balances"><table><thead><tr><th>Type</th></tr></thead><tbody><tr><td>Annual</td></tr></tbody></table></TableFrame>,
    );
    expect(screen.getByRole('region', { name: 'Balances' }).className).toContain('[&_thead]:sticky');
  });

  it('selects a menu item from the keyboard and filters a command list', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<DropdownMenu label="Actions" items={[{ id: 'edit', label: 'Edit', onSelect }, { id: 'close', label: 'Close', onSelect: vi.fn() }]} />);
    const trigger = screen.getByRole('button', { name: 'Actions' });
    await user.click(trigger);
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('menuitem', { name: 'Close' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
    expect(onSelect).not.toHaveBeenCalled();
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveFocus();

    const onClose = vi.fn();
    render(<CommandPalette label="Destinations" items={[{ id: 'today', label: 'Today' }, { id: 'tasks', label: 'Tasks' }]} onClose={onClose} />);
    await user.type(screen.getByRole('textbox', { name: 'Destinations' }), 'tas');
    expect(screen.getByRole('option', { name: 'Tasks' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Today' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('loads the next page only when more rows exist', async () => {
    const user = userEvent.setup();
    const onLoadMore = vi.fn();
    const { rerender } = render(<Pagination hasMore loading={false} label="More balances" onLoadMore={onLoadMore} />);
    await user.click(screen.getByRole('button', { name: 'More balances' }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    rerender(<Pagination hasMore loading label="More balances" onLoadMore={onLoadMore} />);
    const busy = screen.getByRole('button', { name: 'More balances' });
    expect(busy).toHaveAttribute('aria-busy', 'true');
    await user.click(busy);
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    rerender(<Pagination hasMore={false} label="More balances" onLoadMore={onLoadMore} />);
    expect(screen.queryByRole('button', { name: 'More balances' })).not.toBeInTheDocument();
    render(<SegmentedControl label="View" value="list" options={[{ id: 'list', label: 'List' }, { id: 'board', label: 'Board' }]} onChange={() => undefined} />);
    expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');
  });
});
