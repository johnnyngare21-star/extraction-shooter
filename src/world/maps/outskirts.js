// The Outskirts: rail yards, warehouses and scavenger camps on the city's edge.
// Smaller and quieter than Downtown, with lighter patrols.

export default {
  id: 'outskirts',
  name: 'The Outskirts',
  blurb: 'Rail yards and gutted warehouses on the edge of the dead grid. Light patrols, modest pickings.',
  seed: 4721,
  block: 26,
  road: 9,
  layout: [
    'WY.S',
    'SW.Y',
    'Y.WS',
    'WSYW',
  ],
  lampSpacing: 12,
  lampOff: 0.3,
  lampFlicker: 0.15,
  clutter: [0, 2],
  skylineHeight: 22,
  atmosphere: {
    fog: 0x2a2018,
    fogDensity: 0.022,
    sky: 0x6a7488,
    ground: 0x4a3420,
    hemi: 1.3,
    moon: 0x8a96b0,
    moonIntensity: 1.3,
  },
  spawns: [
    { gx: 0, gz: 4, dx: 0, dz: -3 },
    { gx: 4, gz: 0, dx: 0, dz: 3 },
    { gx: 0, gz: 0, dx: 3, dz: 0 },
  ],
  extractions: [
    { gx: 4, gz: 4, name: 'Freight Gate' },
    { gx: 2, gz: 0, name: 'Signal Bridge' },
    { gx: 0, gz: 2, name: 'Culvert' },
  ],
  enemies: { scuttler: 9, sentinel: 7, warden: 1 },
  lootMultiplier: 1,
};
