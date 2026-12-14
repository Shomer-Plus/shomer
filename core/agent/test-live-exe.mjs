import dgram from "node:dgram";
import { spawn } from "node:child_process";
import path from "node:path";

const exePath = path.resolve(
  "c:\\Users\\User\\Desktop\\Eliyahu Progress\\Personal Projects\\content-protection\\apps\\web\\public\\downloads\\shomer-windows-x64.exe"
);

function buildQuery(domain) {
  const header = Buffer.from([0xab, 0xcd, 0x01, 0x00, 0x00, 0x01, 0, 0, 0, 0, 0, 0]);
  const parts = domain.split(".").map((label) => {
    const b = Buffer.from(label, "ascii");
    return Buffer.concat([Buffer.from([b.length]), b]);
  });
  return Buffer.concat([header, ...parts, Buffer.from([0x00, 0x00, 0x01, 0x00, 0x01])]);
}

function queryDns(domain, port) {
  return new Promise((resolve, reject) => {
    const sock = dgram.createSocket("udp4");
    const timer = setTimeout(() => {
      sock.close();
      reject(new Error(`Timeout for ${domain}`));
    }, 4000);
    sock.on("message", (msg) => {
      clearTimeout(timer);
      const rcode = msg[3] & 0x0f;
      const ancount = msg.readUInt16BE(6);
      let ip = null;
      if (ancount > 0 && msg.length >= 4) {
        ip = `${msg[msg.length - 4]}.${msg[msg.length - 3]}.${msg[msg.length - 2]}.${msg[msg.length - 1]}`;
      }
      sock.close();
      resolve({ domain, rcode, ancount, ip });
    });
    sock.send(buildQuery(domain), port, "127.0.0.1");
  });
}

const proc = spawn(exePath, ["start", "--port", "15353"], { stdio: ["ignore", "pipe", "pipe"] });
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error("Startup timeout")), 5000);
  proc.stdout.on("data", (d) => {
    const text = d.toString();
    process.stdout.write(text);
    if (text.includes("ACTIVE")) {
      clearTimeout(t);
      resolve();
    }
  });
  proc.stderr.on("data", (d) => process.stderr.write(d.toString()));
});

try {
  const tests = [
    "youtube.com",
    "encrypted-tbn0.gstatic.com",
    "google.com",
    "use-application-dns.net",
    "wikipedia.org",
  ];
  for (const domain of tests) {
    const res = await queryDns(domain, 15353);
    console.log("RESULT:", JSON.stringify(res));
  }
} finally {
  proc.kill();
}
