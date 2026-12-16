// Item catalogue and loot tables. Values are in credits (cr).

export const ITEMS = {
  scrap: { name: 'Scrap Metal', value: 20, weight: 2 },
  wiring: { name: 'Copper Wiring', value: 35, weight: 1 },
  circuit: { name: 'Circuit Board', value: 65, weight: 1 },
  servo: { name: 'Servo Motor', value: 95, weight: 2 },
  battery: { name: 'Fusion Cell', value: 150, weight: 2 },
  optics: { name: 'Sensor Optics', value: 120, weight: 1 },
  datacore: { name: 'Data Core', value: 420, weight: 1, rare: true },
  medkit: { name: 'Field Medkit', value: 50, weight: 1, use: 'medkit' },
  armour: { name: 'Armour Plate', value: 60, weight: 3, use: 'armour' },
  shells: { name: 'Shotgun Shells', ammo: 'shells', amount: 8 },
  cells: { name: 'Power Cells', ammo: 'cells', amount: 30 },
};

export const TABLES = {
  1: [
    { id: 'scrap', w: 6 }, { id: 'wiring', w: 4 }, { id: 'circuit', w: 2 }, { id: 'medkit', w: 2.5 },
    { id: 'shells', w: 2 }, { id: 'cells', w: 2 }, { id: 'armour', w: 1.2 }, { id: 'battery', w: 0.6 },
    { id: 'datacore', w: 0.15 },
  ],
  2: [
    { id: 'wiring', w: 3 }, { id: 'circuit', w: 4 }, { id: 'servo', w: 2 }, { id: 'medkit', w: 2.5 },
    { id: 'shells', w: 2.5 }, { id: 'cells', w: 3 }, { id: 'armour', w: 2 }, { id: 'battery', w: 1.5 },
    { id: 'optics', w: 1 }, { id: 'datacore', w: 0.5 },
  ],
  3: [
    { id: 'circuit', w: 3 }, { id: 'servo', w: 3 }, { id: 'battery', w: 3 }, { id: 'optics', w: 2 },
    { id: 'datacore', w: 2 }, { id: 'armour', w: 2 }, { id: 'cells', w: 3 }, { id: 'medkit', w: 2 },
  ],
  // What robots drop when they're scrapped
  scuttler: [{ id: 'scrap', w: 5 }, { id: 'wiring', w: 3 }, { id: 'shells', w: 1 }],
  sentinel: [{ id: 'servo', w: 3 }, { id: 'circuit', w: 3 }, { id: 'cells', w: 3 }, { id: 'optics', w: 1.5 }, { id: 'medkit', w: 1 }],
  warden: [{ id: 'battery', w: 4 }, { id: 'servo', w: 3 }, { id: 'datacore', w: 2 }, { id: 'optics', w: 2 }],
};

export const PACK_CAPACITY = 20;
