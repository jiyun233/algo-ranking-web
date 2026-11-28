import { useEffect, useRef } from 'react';
import { liveApi } from '../api';
import type { DataChangeEvent } from '../api';

export function useLiveData(onChange: (event: DataChangeEvent) => void, delay = 350): void {
  const handlerRef = useRef(onChange);

  useEffect(() => {
    handlerRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    let timer: number | null = null;
    const unsubscribe = liveApi.subscribe((event) => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        handlerRef.current(event);
      }, delay);
    });
    return () => {
      unsubscribe();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [delay]);
}