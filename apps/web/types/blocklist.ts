export type BlocklistCategoryId =
  | "nsfw"
  | "gambling"
  | "malware_tif"
  | "bypass_doh_vpn"
  | "ads_oisd"
  | "native_telemetry"
  | "nrd_crypto";

export interface BlocklistPackEntry {
  category: BlocklistCategoryId;
  fileName: string;
  domainCount: number;
  gzipBytes: number;
  sha256: string;
  sourceName: string;
  sourceUrl: string;
}

export interface BlocklistManifest {
  schemaVersion: 1;
  generatedAt: string;
  totalDomains: number;
  packs: BlocklistPackEntry[];
}

export interface CanaryCheckResult {
  passed: boolean;
  missingBlocks: string[];
  falsePositives: string[];
}
