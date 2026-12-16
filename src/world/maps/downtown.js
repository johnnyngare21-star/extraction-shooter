// Downtown: dead office towers, apartment blocks and plazas in the old core.
// Bigger, darker and heavily patrolled, with the richest pickings in the city.

export default {
  id: 'downtown',
  name: 'Downtown',
  blurb: 'Gutted towers and choked plazas in the old core. Wardens on the boulevards, rich pickings in the lobbies.',
  seed: 9187,
  block: 24,
  road: 10,
  layout: [
    'TBSBT',
    'BP.TB',
    'STBPS',
    'BT.BT',
    'TBSBT',
  ],
  lampSpacing: 11,
  lampOff: 0.3,
  lampFlicker: 0.2,
  clutter: [1, 3],
  skylineHeight: 48,
  timeLimit: 1080,
  atmosphere: {
    fog: 0x261c14,
    fogDensity: 0.026,
    sky: 0x5e6678,
    ground: 0x4a3018,
    hemi: 1.4,
    moon: 0x8088a0,
    moonIntensity: 1.2,
  },
  spawns: [
    { gx: 0, gz: 5, dx: 4, dz: 0 },
    { gx: 5, gz: 0, dx: -4, dz: 0 },
    { gx: 0, gz: 0, dx: 0, dz: 4 },
    { gx: 5, gz: 5, dx: 0, dz: -4 },
  ],
  extractions: [
    { gx: 2, gz: 0, name: 'Rooftop Hoist' },
    { gx: 5, gz: 3, name: 'Metro Stair' },
    { gx: 0, gz: 2, name: 'Storm Drain' },
    { gx: 3, gz: 5, name: 'Overpass' },
  ],
  enemies: { scuttler: 14, sentinel: 13, warden: 3 },
  lootMultiplier: 1.25,
};
