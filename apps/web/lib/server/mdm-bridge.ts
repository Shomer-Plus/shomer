import crypto from "node:crypto";
import { buildInstallProfileMdmCommand } from "@/lib/domain/ios-mdm";

export type MdmPushResult =
  | { mode: "offline_usb"; queued: false; reason: "NANOMDM_NOT_CONFIGURED" }
  | { mode: "nanomdm_ota"; queued: true; commandUuid: string }
  | { mode: "nanomdm_ota"; queued: false; reason: string; statusCode?: number };

export interface MdmBridgeAdapter {
  isConfigured(): boolean;
  pushProfile(udid: string, mobileconfigXml: string): Promise<MdmPushResult>;
}

export interface NanoMdmBridgeOptions {
  baseUrl?: string;
  apiKey?: string;
  fetchImpl?: typeof fetch;
}

export function createNanoMdmBridge(opts: NanoMdmBridgeOptions = {}): MdmBridgeAdapter {
  const baseUrl = (opts.baseUrl ?? process.env.NANOMDM_URL ?? "").trim().replace(/\/+$/, "");
  const apiKey = (opts.apiKey ?? process.env.NANOMDM_API_KEY ?? "").trim();
  const fetchFn = opts.fetchImpl ?? fetch;

  return {
    isConfigured() {
      return Boolean(baseUrl && apiKey);
    },

    async pushProfile(udid, mobileconfigXml) {
      if (!baseUrl || !apiKey) {
        return {
          mode: "offline_usb",
          queued: false,
          reason: "NANOMDM_NOT_CONFIGURED",
        };
      }

      const cleanUdid = encodeURIComponent(udid.trim());
      const commandUuid = `shmr_mdm_${crypto.randomBytes(8).toString("hex")}`;
      const plist = buildInstallProfileMdmCommand(mobileconfigXml, commandUuid);
      const authHeader = `Basic ${Buffer.from(`nanomdm:${apiKey}`).toString("base64")}`;

      const res = await fetchFn(`${baseUrl}/v1/enqueue/${cleanUdid}`, {
        method: "PUT",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/xml; charset=utf-8",
        },
        body: plist,
      });

      if (!res.ok) {
        return {
          mode: "nanomdm_ota",
          queued: false,
          reason: `NanoMDM returned HTTP ${res.status}`,
          statusCode: res.status,
        };
      }

      return {
        mode: "nanomdm_ota",
        queued: true,
        commandUuid,
      };
    },
  };
}

export function getMdmBridge(): MdmBridgeAdapter {
  return createNanoMdmBridge();
}
