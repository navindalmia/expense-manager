import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { CategoryLoadError } from '../CategoryLoadError';

describe('CategoryLoadError', () => {
  it('should call onRetry when Retry is pressed', () => {
    const onRetry = vi.fn();
    const { container } = render(<CategoryLoadError onRetry={onRetry} disabled={false} />);

    fireEvent.click(container.querySelector('[testid="edit-expense-category-retry-button"]') as HTMLElement);

    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
