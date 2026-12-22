// Mock data layer — swap with a real backend / Solana program later.
// Wallet public keys are public identifiers; no wallet secrets are stored here.

export type Role = "admin" | "student" | "public";
export type CertStatus = "valid" | "revoked";
export type CertificateRole = "Peserta" | "Panitia" | "Pembicara" | "Juara";

export interface DemoWallet {
  publicKey: string;
  label: string;
  role: Role;
  studentNim?: string;
}

export interface Student {
  nim: string;
  name: string;
  wallet: string;
}

/** On-chain (simulated) record */
export interface OnChainRecord {
  hash: string;
  status: CertStatus;
  timestamp: string;
  issuer: string;
  txSignature: string;
  slot?: number;
}

/** Off-chain (database) record */
export interface OffChainRecord {
  studentName: string;
  nim: string;
  activity: string;
  organizer: string;
  role: CertificateRole;
  eventDate: string;
  description: string;
}

export interface Certificate {
  id: string;
  code: string;
  memo?: string;
  salt?: string;
  fileHash?: string;
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  onchain?: boolean;
  source: "demo" | "devnet";
  pda?: string;
  onChain: OnChainRecord;
  offChain: OffChainRecord;
  createdAt: string;
  updatedAt: string;
}

export type AuditAction = "issue" | "update" | "revoke" | "restore" | "verify";

export interface AuditEntry {
  id: string;
  action: AuditAction;
  code: string;
  actor: string;
  at: string;
  note: string;
}

export const ADMIN_WALLET = "AdmN7kQ2c9VwXo3LpRt8uYbE5sZfH1mJ4gDq6KxUaPc";
export const PHANTOM_ADMIN_WALLET = "B9G7SCRYK3ozA4X6WyoUcc3nN5cA2vcoddwF9326i3Cp";

export const STUDENTS: Student[] = [
  {
    nim: "DUMMY-2101",
    name: "Andi Pratama (dummy)",
    wallet: "StuA4pX9mKe2LwQ7rTz3vN8bY1cH5dJ6fG0sUaPq2Rw",
  },
  {
    nim: "DUMMY-2102",
    name: "Bunga Lestari (dummy)",
    wallet: "StuB8nR3qWe5TyU1iO9pAs2dF6gH4jK7lZxCvBnM3Qe",
  },
  {
    nim: "DUMMY-2103",
    name: "Citra Wibowo (dummy)",
    wallet: "StuC2mN5bV8cX1zL4kJ7hG9fD3sA6pO0iU2yTrE5Wq",
  },
];

export const DEMO_WALLETS: DemoWallet[] = [
  { publicKey: ADMIN_WALLET, label: "Admin Kampus", role: "admin" },
  { publicKey: PHANTOM_ADMIN_WALLET, label: "Admin Kampus (Phantom)", role: "admin" },
  ...STUDENTS.map((s) => ({
    publicKey: s.wallet,
    label: s.name,
    role: "student" as Role,
    studentNim: s.nim,
  })),
];

export const ACTIVITIES = [
  "Seminar Nasional Teknologi Blockchain",
  "Workshop UI/UX Design",
  "Lomba Karya Tulis Ilmiah",
  "Pelatihan Kepemimpinan Mahasiswa",
  "Hackathon Kampus 2026",
  "Webinar Keamanan Siber",
];

/** Deterministic dummy SHA-256-looking hash (NOT cryptographic; demo only). */
export function dummyHash(input: string): string {
  let out = "";
  let h1 = 0x811c9dc5;
  for (let round = 0; round < 8; round++) {
    for (let i = 0; i < input.length; i++) {
      h1 ^= input.charCodeAt(i) + round * 31;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
    }
    out += h1.toString(16).padStart(8, "0");
  }
  return out;
}

export function makeCode(seed: number): string {
  const n = (seed * 7919 + 1013) % 1000000;
  return `CC-2026-${n.toString(36).toUpperCase().padStart(4, "0")}`;
}

function seedCert(
  i: number,
  s: Student,
  activity: string,
  date: string,
  status: CertStatus,
  role: CertificateRole = "Peserta",
): Certificate {
  const code = makeCode(i + 1);
  const ts = `${date}T09:00:00.000Z`;
  return {
    id: `cert-${i + 1}`,
    code,
    source: "demo",
    onChain: {
      hash: dummyHash(`${code}|${s.nim}|${activity}|${date}`),
      status,
      timestamp: ts,
      issuer: ADMIN_WALLET,
      txSignature: dummyHash(`tx-${code}`).slice(0, 44),
    },
    offChain: {
      studentName: s.name,
      nim: s.nim,
      activity,
      organizer: "BEM Universitas Contoh",
      role,
      eventDate: date,
      description: `Sertifikat ${role.toLowerCase()} kegiatan ${activity}.`,
    },
    createdAt: ts,
    updatedAt: ts,
  };
}

export function seedCertificates(): Certificate[] {
  const dates = [
    "2026-03-12",
    "2026-04-02",
    "2026-05-18",
    "2026-06-07",
    "2026-07-21",
    "2026-08-15",
    "2026-09-03",
  ];
  const list: Certificate[] = [];
  let i = 0;
  dates.forEach((d, di) => {
    STUDENTS.forEach((s, si) => {
      if ((di + si) % 3 === 2) return;
      const status: CertStatus = i === 4 || i === 11 ? "revoked" : "valid";
      list.push(
        seedCert(
          i,
          s,
          ACTIVITIES[(di + si) % ACTIVITIES.length]!,
          d,
          status,
          si === 0 && di % 2 ? "Panitia" : "Peserta",
        ),
      );
      i++;
    });
  });
  return list;
}

export function seedAudit(certs: Certificate[]): AuditEntry[] {
  const entries: AuditEntry[] = certs.map((c) => ({
    id: `a-${c.id}`,
    action: "issue",
    code: c.code,
    actor: ADMIN_WALLET,
    at: c.createdAt,
    note: `Diterbitkan untuk ${c.offChain.nim}`,
  }));
  certs
    .filter((c) => c.onChain.status === "revoked")
    .forEach((c) =>
      entries.push({
        id: `r-${c.id}`,
        action: "revoke",
        code: c.code,
        actor: ADMIN_WALLET,
        at: c.createdAt.replace("09:00", "15:30"),
        note: "Dicabut: data peserta keliru",
      }),
    );
  return entries.sort((a, b) => b.at.localeCompare(a.at));
}

export const SEED_VERIFY_COUNT = 37;
