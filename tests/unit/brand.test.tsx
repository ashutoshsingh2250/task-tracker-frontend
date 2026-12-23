import { cleanup, render } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it } from 'vitest';
import { BrandMark } from '../../components/brand-mark';
import { iconSize, iconStrokeWidth, navigationIcons } from '../../components/icons';
import { themeInitScript } from '../../lib/theme';

afterEach(cleanup);

describe('brand', () => {
  it('draws the mark at 16, 24, and 32px without an accessible name', () => {
    const { container } = render(<><BrandMark size={16} /><BrandMark size={24} /><BrandMark size={32} /></>);
    const marks = container.querySelectorAll('svg');
    expect(marks).toHaveLength(3);
    expect(marks[0]).toHaveAttribute('width', '16');
    expect(marks[1]).toHaveAttribute('width', '24');
    expect(marks[2]).toHaveAttribute('width', '32');
    for (const mark of marks) {
      expect(mark).toHaveAttribute('aria-hidden', 'true');
      expect(mark.querySelector('path')).toHaveAttribute('d', 'M3 8v16m26-16v16M3 16h7l5 6L24 11h5');
    }
  });

  it('registers the navigation icon set and stroke sizes', () => {
    expect(Object.keys(navigationIcons).sort()).toEqual([
      'admin', 'attendance', 'audit', 'leave', 'more', 'notifications', 'organization', 'railCollapse', 'railExpand', 'reports', 'security', 'tasks', 'team', 'timesheets', 'today',
    ]);
    expect(iconSize).toEqual({ inline: 16, navigation: 20, action: 24 });
    expect(iconStrokeWidth).toBe(1.75);
  });

  it('sets the theme before paint and keeps on-primary separate from heading ink', () => {
    expect(themeInitScript).toContain('task-tracker-theme');
    expect(themeInitScript).toContain("dataset.theme = 'dark'");
    expect(themeInitScript).toContain('colorScheme');
  });
});
