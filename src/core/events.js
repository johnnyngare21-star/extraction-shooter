// Minimal event emitter used to decouple game systems from UI and audio.

export function createEvents() {
  const map = new Map();
  return {
    on(name, fn) {
      if (!map.has(name)) map.set(name, new Set());
      map.get(name).add(fn);
      return () => map.get(name)?.delete(fn);
    },
    emit(name, ...args) {
      const set = map.get(name);
      if (set) for (const fn of [...set]) fn(...args);
    },
    clear() {
      map.clear();
    },
  };
}
