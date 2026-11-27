export type MiningEntry = {
  id: string;
  material_name: string;
  material_type: string | null;
  quantity: number;
  quality: number;
  location: string | null;
  session_name: string | null;
  notes: string | null;
  mined_at: string;
  created_at: string;
  updated_at: string;
};

export type MaterialSummary = {
  material_name: string;
  entry_count: number;
  total_quantity: number;
  avg_quality: number;
  min_quality: number;
  max_quality: number;
};

export type QualitySummary = {
  quality_band: string;
  entry_count: number;
  total_quantity: number;
};

export type MiningInput = {
  materialName: string;
  materialType?: string;
  quantity: number;
  quality: number;
  location?: string;
  sessionName?: string;
  notes?: string;
  minedAt?: string;
};
