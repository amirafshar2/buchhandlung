// Einfacher prozessinterner Mutex. Bestellungen, Stornos und Bestandsänderungen laufen
// nacheinander, damit Prüfen und Abziehen des Bestands nicht verzahnt werden.
// DB-Variante: stattdessen eine Transaktion (z. B. SELECT … FOR UPDATE oder bedingtes UPDATE).
const chains = new Map();

export function withLock(key, fn) {
  const prev = chains.get(key) || Promise.resolve();
  const run = prev.then(() => fn());
  chains.set(key, run.catch(() => {}));
  return run;
}

export const STOCK_LOCK = 'stock';
