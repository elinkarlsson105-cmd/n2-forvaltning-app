import { useState, useEffect, useCallback, useRef } from "react";
import { harHalvskrivet } from "./halvskrivet.js";

// Vald flik, förening och öppen order ligger i adressen. Därför går bakåtknappen till
// förra vyn i stället för ut ur appen, och en omladdning visar samma sak igen.
//   /?flik=felanmalan&forening=<id>&order=<id>&underlag=<id>
const FLIKAR = ["oversikt", "checklistor", "arenden", "felanmalan", "tillaggstjanst", "debitering", "backup"];
const MED_ORDER = ["felanmalan", "tillaggstjanst", "debitering"];
const MINNE = "n2-vy"; // senaste flik och förening, för den här webbläsarfliken
const START = { flik: "oversikt", forening: "all", order: null, underlag: null };

function las(sokstrang) {
  const q = new URLSearchParams(sokstrang);
  const flik = FLIKAR.includes(q.get("flik")) ? q.get("flik") : START.flik;
  const order = MED_ORDER.includes(flik) ? q.get("order") : null;
  return { flik, forening: q.get("forening") ? `org:${q.get("forening")}` : "all", order, underlag: order ? q.get("underlag") : null };
}

function adress({ flik, forening, order, underlag }) {
  const q = new URLSearchParams();
  if (flik !== START.flik) q.set("flik", flik);
  if (forening.startsWith("org:")) q.set("forening", forening.slice(4));
  if (order) q.set("order", order);
  if (order && underlag) q.set("underlag", underlag);
  const text = q.toString();
  return text ? `/?${text}` : "/";
}

const iN2 = () => window.location.pathname === "/";
const halvskrivetI = (flik) => harHalvskrivet(document.querySelector(`[data-flik="${flik}"]`));

function start() {
  const tom = { ...START, kvar: {} };
  if (iN2() && window.location.search) return { ...tom, ...las(window.location.search) };
  // Tillbaka från Tillsyner eller Driftrapport: visa den flik man lämnade.
  try {
    const minne = sessionStorage.getItem(MINNE);
    return minne ? { ...tom, ...las(minne), order: null, underlag: null } : tom;
  } catch {
    return tom;
  }
}

export function useVy() {
  const [vy, setVy] = useState(start);
  const nu = useRef(vy);
  // Sant när vyn öppnades härifrån appen, så att "Tillbaka" kan gå samma väg som bakåtknappen.
  const oppnad = useRef(iN2() && !!window.history.state?.oppnad);
  const tillat = useRef(false);
  // Fråga innan något halvskrivet försvinner: null | { gaVidare, order }
  const [fraga, setFraga] = useState(null);

  const satt = useCallback((nasta) => {
    nu.current = nasta;
    setVy(nasta);
    try {
      sessionStorage.setItem(MINNE, adress({ ...nasta, order: null }).slice(1));
    } catch {
      // utan minne öppnas översikten i stället
    }
  }, []);

  // En flik med något halvskrivet ligger kvar dold, med sin öppna order.
  const bytFlik = (fran, till) => {
    if (fran.flik === till.flik) return { ...till, kvar: fran.kvar };
    const kvar = { ...fran.kvar };
    delete kvar[till.flik];
    if (halvskrivetI(fran.flik)) kvar[fran.flik] = { order: fran.order, underlag: fran.underlag };
    return { ...till, kvar };
  };

  // ersatt: byt adress utan att lägga ett nytt steg i historiken
  const visa = useCallback((andring, { ersatt = false } = {}) => {
    const fran = nu.current;
    const byter = andring.flik && andring.flik !== fran.flik;
    const till = { ...fran, ...(byter ? { order: null, underlag: null, ...fran.kvar[andring.flik] } : {}), ...andring };
    const nasta = bytFlik(fran, till);
    if (iN2() && adress(nasta) !== adress(fran)) {
      if (ersatt) window.history.replaceState({ oppnad: false }, "", adress(nasta));
      else window.history.pushState({ oppnad: true }, "", adress(nasta));
      oppnad.current = !ersatt;
    }
    satt(nasta);
    if (nasta.order && nasta.order !== fran.order) window.scrollTo(0, 0);
  }, [satt]);

  useEffect(() => {
    if (iN2()) window.history.replaceState({ oppnad: oppnad.current }, "", adress(nu.current));
    const bakat = () => {
      const lov = tillat.current;
      tillat.current = false;
      if (!iN2()) return;
      const fran = nu.current;
      let till = las(window.location.search);
      const gomd = till.flik !== fran.flik && fran.kvar[till.flik];
      if (gomd && halvskrivetI(till.flik)) {
        till = { ...till, ...gomd };
        window.history.replaceState(window.history.state, "", adress(till));
      }
      const byterOrder = till.flik === fran.flik && (till.order !== fran.order || till.underlag !== fran.underlag);
      if (byterOrder && !lov && halvskrivetI(fran.flik)) {
        // Stanna kvar och fråga först.
        window.history.pushState({ oppnad: true }, "", adress(fran));
        oppnad.current = true;
        setFraga({
          gaVidare: () => {
            tillat.current = true;
            window.history.back();
          },
        });
        return;
      }
      oppnad.current = !!window.history.state?.oppnad;
      setFraga(null);
      satt(bytFlik(fran, till));
    };
    window.addEventListener("popstate", bakat);
    return () => window.removeEventListener("popstate", bakat);
  }, [satt]);

  // Öppnar en order i en annan flik. Frågar om fliken redan har en annan order med något halvskrivet.
  const visaOrder = useCallback((andring) => {
    const gomd = nu.current.kvar[andring.flik];
    if (gomd && gomd.order !== andring.order && halvskrivetI(andring.flik)) setFraga({ gaVidare: () => visa(andring), order: true });
    else visa(andring);
  }, [visa]);

  // Stänger underlaget eller ordern. anda: utan att fråga om något halvskrivet.
  const tillbaka = useCallback((anda = false) => {
    const ga = () => {
      if (oppnad.current) {
        tillat.current = true;
        window.history.back();
      } else visa(nu.current.underlag ? { underlag: null } : { order: null }, { ersatt: true });
    };
    if (!anda && halvskrivetI(nu.current.flik)) setFraga({ gaVidare: ga });
    else ga();
  }, [visa]);

  return { vy, adress: adress(vy), visa, visaOrder, tillbaka, fraga, stangFraga: () => setFraga(null) };
}
