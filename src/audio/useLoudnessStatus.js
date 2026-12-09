import { useSyncExternalStore } from 'react';
import { loudnessQueue } from './loudnessQueue';

// Estado da medição de volume de um arquivo ('pending' enquanto está na fila).
export const useLoudnessStatus = (fileId) => useSyncExternalStore(
    loudnessQueue.subscribe,
    () => (fileId ? loudnessQueue.status(fileId) : null)
);
