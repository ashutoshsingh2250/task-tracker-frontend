'use client';

import { useRef } from 'react';
import { useMutation, type UseMutationOptions } from '@tanstack/react-query';

// A second submit can arrive before React renders the disabled button.
export function useFormMutation<Data, Variables = void>(options: UseMutationOptions<Data, Error, Variables>) {
  const pending = useRef(false);
  const mutation = useMutation({
    ...options,
    onSettled: async (...result) => {
      try {
        await options.onSettled?.(...result);
      } finally {
        pending.current = false;
      }
    },
  });
  function mutate(...args: Parameters<typeof mutation.mutate>) {
    if (pending.current) return;
    pending.current = true;
    mutation.mutate(...args);
  }
  return { ...mutation, mutate };
}
