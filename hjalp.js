export const uid = () => Math.random().toString(36).slice(2, 10);

export const round1 = (v) => Math.round(v * 10) / 10;

export const pctDiff = (now, before) =>
  now == null || before == null || !(Math.abs(before) > 0) ? null : ((now - before) / before) * 100;

export const fmtNum = (v, d = 1) =>
  v == null || isNaN(v) ? "—" : Number(v).toLocaleString("sv-SE", { maximumFractionDigits: d });

export const fmtPct = (v) => (v == null ? null : `${v > 0 ? "+" : ""}${fmtNum(v, 0)} %`);
export const parseNum = (text) => {
  const v = String(text).replace(/[\s\u00a0]/g, "").replace(",", ".");
  return v !== "" && Number.isFinite(Number(v)) ? Number(v) : null;
};
