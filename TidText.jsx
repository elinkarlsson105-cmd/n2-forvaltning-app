import { harFaktureradTid, avrundaTimmar } from "../lib/underlag.js";

// Orderns tid. "Loggat" är timmar som ännu inte ligger i ett underlag,
// "totalt fakturerat" är timmarna i orderns underlag (efter ev. justering).
export function TidText({ billing, orderId }) {
  const loggat = avrundaTimmar(billing.unbilledHours(orderId));
  if (!harFaktureradTid(billing, orderId)) return <>{loggat} h loggat</>;
  return (
    <>
      {avrundaTimmar(billing.invoicedHours(orderId))} h totalt fakturerat ·{" "}
      <span style={loggat > 0 ? { color: "#86641F", fontWeight: 600 } : undefined}>{loggat} h loggat</span>
    </>
  );
}
