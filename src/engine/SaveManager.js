// Persistent localStorage save manager with 3 manual slots + autosave.

const PREFIX = 'schorizon_save_v1_';

export class SaveManager {
  static listSlots() {
    const slots = [];
    for (const id of ['auto', 'slot1', 'slot2', 'slot3']) {
      try {
        const raw = localStorage.getItem(PREFIX + id);
        if (!raw) {
          slots.push({ id, label: id === 'auto' ? 'AUTOSAVE' : `SLOT ${id.slice(-1)}`, empty: true });
        } else {
          const parsed = JSON.parse(raw);
          slots.push({
            id,
            label: id === 'auto' ? 'AUTOSAVE' : `SLOT ${id.slice(-1)}`,
            empty: false,
            date: parsed.dateString || '2155.01',
            systemName: parsed.currentSystemName || 'Sol',
            ru: parsed.ru || 0,
            fleetCount: parsed.fleet?.length || 1,
            allies: parsed.allies?.length || 0,
            savedAt: parsed.savedAt || Date.now(),
          });
        }
      } catch {
        slots.push({ id, label: id.toUpperCase(), empty: true });
      }
    }
    return slots;
  }

  static save(slotId, snapshot) {
    try {
      const payload = { ...snapshot, savedAt: Date.now() };
      localStorage.setItem(PREFIX + slotId, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  static load(slotId) {
    try {
      const raw = localStorage.getItem(PREFIX + slotId);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  static clear(slotId) {
    try {
      localStorage.removeItem(PREFIX + slotId);
    } catch {
      // ignore
    }
  }
}
