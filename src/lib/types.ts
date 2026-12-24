/** Money is stored in whole paise and dates as YYYY-MM-DD (IST). null always means "not known". */
export type IpoStatus = "upcoming" | "open" | "closed" | "listed";
export type IpoType = "Mainboard" | "SME";

export interface Source {
  name: string;
  url: string;
  fetchedAt: Date;
}

/** Share counts or times subscribed. In SME issues "retail" means individual investors. */
export interface Categories {
  qib: number | null;
  nii: number | null;
  bnii: number | null;
  snii: number | null;
  retail: number | null;
}

/** One snapshot of the exchange bid book. */
export interface Bids {
  at: Date;
  offered: Categories & { others: number };
  bid: Categories & { others: number };
  totalApplications: number | null;
  retailApplications: number | null;
}

export interface IpoDetails {
  source: Source;
  registrar: string | null;
  faceValuePaise: number | null;
  /** Lower end of the price band. Missing on details saved before it was collected. */
  priceLowPaise?: number | null;
  freshIssuePaise: number | null;
  ofsPaise: number | null;
  promoterHolding: { before: string; after: string } | null;
  leadManagers: string[];
  documents: { label: string; url: string }[];
  sellers: { name: string; shares: number }[];
  reservation: { category: string; shares: number }[];
  financials: { period: string; incomePaise: number | null; patPaise: number | null }[];
  kpis: { label: string; value: string }[];
  bids: Bids | null;
}

export interface Ipo {
  _id: string; // slug
  name: string;
  type: IpoType;
  exchange: string | null;
  status: IpoStatus;
  allotmentOut: boolean;
  pricePaise: number | null;
  lotSize: number | null;
  issueSizePaise: number | null;
  peRatio: number | null;
  hasAnchor: boolean | null;
  open: string | null;
  close: string | null;
  allotment: string | null;
  listing: string | null;
  subscriptionTimes: number | null;
  /** Live times subscribed by category. */
  categories?: Categories;
  /** When the exchange figures behind `categories` were taken. */
  categoriesAt?: Date;
  gmpPaise: number | null;
  gmpHighPaise: number | null;
  listedPricePaise: number | null;
  sourceUpdatedLabel: string | null;
  isDemo: boolean;
  /** A correction by an admin, used instead of the feed until it is removed. */
  manualGmp?: { paise: number | null; at: Date };
  /** Set when loading, if the GMP shown is the correction. */
  gmpByHand?: boolean;
  source: Source;
  /** Set once the IPO is matched on Chittorgarh. */
  detailsUrl?: string;
  details?: IpoDetails;
}

/** One stored reading. A null value records that a quote disappeared. */
export interface Reading {
  ipoId: string;
  value: number | null;
  at: Date;
  source: string;
  entryMethod: "feed" | "manual" | "demo";
}

export interface DataSource {
  _id: string;
  state: "ok" | "error" | "blocked" | "never";
  nextAllowedAt: Date;
  lastSuccessAt: Date | null;
  lastError: string | null;
  catalogueAt?: Date;
  lastManualAt?: Date;
}

export interface PanRecord {
  _id: string;
  userId: string;
  nickname: string;
  /** AES-256-GCM. The key is never stored in the database. */
  encrypted: string;
  hash: string;
  consentAt: Date;
  createdAt: Date;
}

/** One PAN's application in one IPO, recorded by the user. */
export interface Application {
  _id: string;
  userId: string;
  panId: string;
  ipoId: string;
  ipoName: string;
  pricePaise: number | null;
  category: "Retail" | "Individual" | "sNII" | "bNII" | "Employee" | "Shareholder";
  shares: number;
  status: "waiting" | "allotted" | "not_allotted";
  sharesAllotted: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuditEntry {
  _id: string;
  at: Date;
  by: string;
  action: string;
}

/** One record for all login emails. Never holds an address. */
export interface MailStatus { _id: "login"; lastSentAt?: Date; lastFailedAt?: Date; lastError: string | null; failures: number }
