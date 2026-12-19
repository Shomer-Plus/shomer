export interface ParsedDnsResponseRecords {
  cnames: string[];
  ipv4s: string[];
  ipv6s: string[];
}

export type DnsSecurityReason =
  | "ok"
  | "idn_homograph"
  | "cname_cloaking"
  | "dns_rebinding";

export interface DnsSecurityVerdict {
  blocked: boolean;
  reason: DnsSecurityReason;
  matchedValue?: string;
}
