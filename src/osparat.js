import { uid } from "./hjalp.js";

/* ------------------------------------------------------------------ */
/*  Osparade ändringar på enheten. En ändring läggs här innan den      */
/*  skickas till databasen och tas bort när den är sparad. Stängs      */
/*  appen däremellan går ändringen att spara nästa gång den öppnas.    */
/*  { id, anvandare, tid, bas, mitt } bas = läget ändringen gjordes i  */
/* ------------------------------------------------------------------ */
const DB = "n2-osparat";
const LAGER = "andringar";
const las = (id) => `${DB}-${id}`;

// En post per öppen flik, så att en flik som sparar inte tar bort en annans ändring.
// Låset släpps när fliken stängs och visar vilka poster som hör till en öppen flik.
const flik = uid();
try {
  navigator.locks?.request(las(flik), () => new Promise(() => {})).catch(() => {});
} catch (e) {
  /* äldre webbläsare */
}

const oppna = () =>
  new Promise((resolve, reject) => {
    const q = indexedDB.open(DB, 1);
    q.onupgradeneeded = () => q.result.createObjectStore(LAGER, { keyPath: "id" });
    q.onsuccess = () => resolve(q.result);
    q.onerror = () => reject(q.error);
  });

// En sak i taget, så att en borttagning aldrig går före det som sparades innan.
let ko = Promise.resolve();
const kor = (lage, f) => {
  const jobb = ko.then(async () => {
    const db = await oppna();
    try {
      return await new Promise((resolve, reject) => {
        const t = db.transaction(LAGER, lage);
        const svar = f(t.objectStore(LAGER));
        t.oncomplete = () => resolve(svar.result);
        t.onerror = t.onabort = () => reject(t.error);
      });
    } finally {
      db.close();
    }
  });
  ko = jobb.catch(() => {});
  return jobb;
};
const tyst = (jobb) => jobb.catch((e) => console.error("Osparade ändringar på enheten:", e));

export const laggOsparat = (anvandare, bas, mitt) =>
  tyst(kor("readwrite", (l) => l.put({ id: flik, anvandare, tid: new Date().toISOString(), bas, mitt })));
export const taBortOsparat = (id = flik) => tyst(kor("readwrite", (l) => l.delete(id)));
export const rensaOsparat = () => tyst(kor("readwrite", (l) => l.clear()));
export const finnsOsparat = async () => ((await tyst(kor("readonly", (l) => l.count()))) || 0) > 0;

// Det som blev kvar när appen stängdes, äldst först.
export async function hamtaOsparat(anvandare) {
  const alla = (await tyst(kor("readonly", (l) => l.getAll()))) || [];
  if (!alla.length) return [];
  let oppna = [];
  try {
    oppna = ((await navigator.locks?.query())?.held || []).map((l) => l.name);
  } catch (e) {
    /* äldre webbläsare */
  }
  return alla
    .filter((x) => x.id !== flik && x.anvandare === anvandare && !oppna.includes(las(x.id)))
    .sort((a, b) => (a.tid < b.tid ? -1 : 1));
}
