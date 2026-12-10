export interface CadModel {
  id: number;
  itemId: number;
  fileName: string;
  rawUrl: string;
  thumbnailUrl?: string | null;
  fileSize?: number;
  uploadedAt?: string;
  revision?: string | null;
}

export interface CadModelUploadResult {
  ok: boolean;
  cadModel?: CadModel;
  message?: string;
  dimensionWarnings?: string[];
}

