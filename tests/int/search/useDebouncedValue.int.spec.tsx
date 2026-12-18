import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useDebouncedValue } from '@/features/search/client/useDebouncedValue'

describe('useDebouncedValue', () => {
  it('updates the value after the delay', () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(
      ({ value }) => useDebouncedValue(value, 300),
      { initialProps: { value: '' } },
    )

    expect(result.current).toBe('')

    rerender({ value: 'lo' })
    expect(result.current).toBe('')

    act(() => {
      vi.advanceTimersByTime(299)
    })
    expect(result.current).toBe('')

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(result.current).toBe('lo')

    vi.useRealTimers()
  })
})
