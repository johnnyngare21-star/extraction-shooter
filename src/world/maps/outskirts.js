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
  lampSpacing: 11,
  lampOff: 0.15,
  lampFlicker: 0.15,
  clutter: [0, 2],
  skylineHeight: 22,
  atmosphere: {
    // Matched to Downtown's brightness
    fog: 0x3a2c20,
    fogDensity: 0.018,
    sky: 0x7a8296,
    ground: 0x5a3c20,
    hemi: 2.4,
    moon: 0x98a2b8,
    moonIntensity: 1.8,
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
