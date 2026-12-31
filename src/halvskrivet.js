// Håller reda på fält som någon har skrivit i men inte sparat, så att de inte
// försvinner när man byter flik eller stänger sidan. När formuläret sparas eller
// avbryts tas fälten bort från sidan och räknas inte längre.
const rorda = new WeakSet();
document.addEventListener("input", (e) => rorda.add(e.target), true);
document.addEventListener("submit", (e) => [...e.target.elements].forEach((f) => rorda.delete(f)), true);

const TEXTFALT = "input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea";

// Finns något halvskrivet i rutan? Listor och kryssrutor räknas bara i formulär,
// för utanför dem är de filter eller sparas direkt.
export const harHalvskrivet = (ruta) =>
  !!ruta &&
  [...ruta.querySelectorAll("input, textarea, select")].some((f) => {
    if (!rorda.has(f) || f.dataset.sparat === "true") return false;
    return f.matches(TEXTFALT) ? f.value.trim() !== "" : !!f.form;
  });

// Frågan när sidan stängs gäller formulär och längre texter. Enstaka fält utanför
// formulär kan ligga kvar på sidan även när de är sparade.
export function varnaVidStangning() {
  const varna = (e) => {
    const kvar = [...document.querySelectorAll("form, textarea")].some((x) =>
      x.matches("form") ? harHalvskrivet(x) : rorda.has(x) && x.value.trim() !== "" && x.dataset.sparat !== "true"
    );
    if (!kvar) return;
    e.preventDefault();
    e.returnValue = "";
  };
  window.addEventListener("beforeunload", varna);
  return () => window.removeEventListener("beforeunload", varna);
}
