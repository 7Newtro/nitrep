/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Parse Worker (V2 Req #34/#35/#58)
 *
 * Pipeline semantic berjalan di Web Worker agar UI tidak freeze, dan
 * melaporkan progres di setiap batas fase NYATA parser (bukan animasi palsu):
 *   [1] Reading report ... [8] Generating executive focus.
 * UI menerima pesan progress -> merender tahapan saat worker benar-benar bekerja.
 *
 * Req #39: error apapun diteruskan ke main thread -> fallback main-thread.
 */

import { parseRawOperationalReport } from './masterParser';
import { setThresholdOverridesFromWorker, UserThresholdOverride } from './rules/thresholdEngine';
import type { CanonicalReportState } from '../schema/types';
import type { ExtractionContext } from './semantic/naturalLanguageExtractor';

export interface ParseWorkerRequest {
  id: number;
  input: string;
  mergeBase?: CanonicalReportState | null;
  sessionContext?: ExtractionContext | null;
  /** V2 Req #34: worker tidak punya localStorage — overrides dioper dari main thread. */
  thresholdOverrides?: UserThresholdOverride[] | null;
}

type WorkerMessage =
  | { type: 'progress'; id: number; stage: number }
  | { type: 'done'; id: number; state: CanonicalReportState }
  | { type: 'error'; id: number; message: string };

// `self` di bawah lib DOM ter-tping sebagai Window — cast eksplisit ke bentuk worker.
const ctx = self as unknown as {
  postMessage: (msg: WorkerMessage) => void;
  onmessage: ((e: MessageEvent) => void) | null;
};

ctx.onmessage = (e: MessageEvent) => {
  const req = e.data as ParseWorkerRequest;
  try {
    if (req.thresholdOverrides) {
      setThresholdOverridesFromWorker(req.thresholdOverrides);
    }
    const parsed = parseRawOperationalReport(
      req.input,
      req.mergeBase ?? undefined,
      req.sessionContext ?? undefined,
      (stage) => ctx.postMessage({ type: 'progress', id: req.id, stage })
    );
    ctx.postMessage({ type: 'done', id: req.id, state: parsed });
  } catch (err) {
    ctx.postMessage({
      type: 'error',
      id: req.id,
      message: err instanceof Error ? err.message : String(err)
    });
  }
};
