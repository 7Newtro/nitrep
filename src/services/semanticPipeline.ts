/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Semantic Pipeline Orchestration (V2 Req #34, #35, #39, #58)
 *
 * Saat user menekan GENERATE REPORT, pipeline berjalan bertahap:
 *   [1] Reading report...        [6] Mapping information...
 *   [2] Resolving context...     [7] Building dashboard...
 *   [3] Understanding terminology... [8] Generating executive focus...
 *   [4] Extracting operational facts... [9] Ready.
 *   [5] Validating observations...
 *
 * Setiap tahap adalah batas fase NYATA di dalam parser (onProgress),
 * dilaporkan dari Web Worker saat parsing berjalan di thread terpisah.
 * Worker gagal/tidak tersedia -> fallback main-thread (Req #39: aplikasi
 * tidak boleh mati).
 */

import { parseRawOperationalReport } from '../parser/masterParser';
import type { ParserProgressFn } from '../parser/masterParser';
import { getThresholdOverridesForWorker } from '../parser/rules/thresholdEngine';
import type { CanonicalReportState } from '../schema/types';
import type { ExtractionContext } from '../parser/semantic/naturalLanguageExtractor';

/** Label tahap pipeline user-facing (Req #58) — index 0 = stage 1. */
export const PIPELINE_STAGE_LABELS: readonly string[] = [
  'Reading report...',
  'Resolving context...',
  'Understanding terminology...',
  'Extracting operational facts...',
  'Validating observations...',
  'Mapping information...',
  'Building dashboard...',
  'Generating executive focus...',
  'Ready.'
];

export const PIPELINE_READY_STAGE = PIPELINE_STAGE_LABELS.length; // 9

export type PipelineStageListener = (stage: number) => void;

let workerSeq = 0;

function supportsWorker(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { Worker?: unknown }).Worker !== 'undefined';
}

function runInWorker(
  input: string,
  mergeBase: CanonicalReportState | undefined,
  sessionContext: ExtractionContext | undefined,
  onStage: PipelineStageListener
): Promise<CanonicalReportState> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('../parser/parseWorker.ts', import.meta.url), { type: 'module' });
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    const id = ++workerSeq;
    let settled = false;
    const cleanup = () => {
      if (!settled) {
        settled = true;
        try { worker.terminate(); } catch { /* non-fatal */ }
      }
    };

    worker.onmessage = (e: MessageEvent) => {
      const msg = e.data as { type: string; id: number; stage?: number; state?: CanonicalReportState; message?: string };
      if (msg?.id !== id) return;
      if (msg.type === 'progress' && typeof msg.stage === 'number') {
        onStage(msg.stage);
      } else if (msg.type === 'done' && msg.state) {
        settled = true;
        resolve(msg.state);
      } else if (msg.type === 'error') {
        cleanup();
        reject(new Error(msg.message || 'Parse worker error'));
      }
    };
    worker.onerror = (ev) => {
      cleanup();
      reject(new Error((ev as ErrorEvent)?.message || 'Parse worker failed to load'));
    };

    // Kirim overrides threshold agar hasil worker identik dengan main-thread
    // (localStorage tidak tersedia di dalam worker).
    let thresholdOverrides: unknown = null;
    try {
      thresholdOverrides = getThresholdOverridesForWorker();
    } catch { thresholdOverrides = null; }

    worker.postMessage({ id, input, mergeBase: mergeBase ?? null, sessionContext: sessionContext ?? null, thresholdOverrides });
  });
}

/**
 * Jalankan pipeline semantic penuh. Selalu resolve dengan state valid —
 * tidak pernah throw ke pemanggil (worker gagal -> main-thread fallback).
 */
export async function runSemanticPipeline(
  input: string,
  mergeBase: CanonicalReportState | undefined,
  sessionContext: ExtractionContext | undefined,
  onStage: PipelineStageListener
): Promise<CanonicalReportState> {
  if (supportsWorker()) {
    try {
      return await runInWorker(input, mergeBase, sessionContext, onStage);
    } catch {
      // Req #39: jangan matikan aplikasi — lanjut main-thread.
    }
  }

  // Fallback main-thread (sinkron): stage [1]..[8] ditembak cepat oleh parser,
  // [9] Ready. tetap ditembak pemanggil setelah state terpasang.
  const onProgress: ParserProgressFn = (stage) => onStage(stage);
  return parseRawOperationalReport(input, mergeBase, sessionContext, onProgress);
}
