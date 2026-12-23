export interface StatusPage { name: string; url: string }
export const BSE: StatusPage = { name: "BSE", url: "https://www.bseindia.com/investors/appli_check.aspx" };

/**
 * Official allotment pages. There is no automatic check: these pages offer no public API,
 * and several ask for a CAPTCHA, which this app must never bypass.
 */
const PAGES: [RegExp, StatusPage][] = [
  [/MUFG|Link Intime/i, { name: "MUFG Intime", url: "https://in.mpms.mufg.com/Initial_Offer/public-issues.html" }],
  [/KFin/i, { name: "KFin Technologies", url: "https://ipostatus.kfintech.com/" }],
  [/Bigshare/i, { name: "Bigshare", url: "https://ipo.bigshareonline.com/IPO_Status.html" }],
  [/Cameo/i, { name: "Cameo", url: "https://ipo.cameoindia.com/" }],
];
export const statusPage = (registrar: string | null | undefined): StatusPage | null =>
  PAGES.find(([test]) => registrar && test.test(registrar))?.[1] ?? null;
