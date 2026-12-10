/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Multi-Report Merger
 */

import { parseRawOperationalReport } from '../masterParser';
import { CanonicalReportState, IngestedReport } from '../../schema/types';

export function mergeMultipleReports(reports: IngestedReport[]): CanonicalReportState {
  if (!reports || reports.length === 0) {
    return parseRawOperationalReport('');
  }
  const combinedRaw = reports.map(r => r.rawText).join('\n\n');
  return parseRawOperationalReport(combinedRaw);
}
