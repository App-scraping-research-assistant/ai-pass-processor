/**
 * <summary>Types used by ai-pass-processor.</summary>
 */
export interface StagingRow {
  Date: string;
  Source: string;
  URL: string;
  Title: string;
  Text: string;
  Metadata: string;
  processed: string;
  /** 1-based row index in the Staging tab (used to flip processed=TRUE). */
  _rowIndex: number;
}
