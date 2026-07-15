export const timeSlots = [
  { id: 'morning', label: '早晨' },
  { id: 'noon', label: '中午' },
  { id: 'evening', label: '傍晚' },
  { id: 'night', label: '夜晚' }
];

export const districts = [
  {
    id: 'central',
    name: '中央商务区',
    x: -6,
    z: -4,
    width: 3.4,
    depth: 3.1,
    baseHeight: 1.8,
    metrics: {
      morning: { heat: 72, people: 16800, energy: 68 },
      noon: { heat: 88, people: 24600, energy: 82 },
      evening: { heat: 94, people: 31200, energy: 89 },
      night: { heat: 58, people: 9800, energy: 54 }
    }
  },
  {
    id: 'river',
    name: '滨河生活区',
    x: 2,
    z: -5,
    width: 3.1,
    depth: 2.8,
    baseHeight: 1.2,
    metrics: {
      morning: { heat: 48, people: 9200, energy: 41 },
      noon: { heat: 56, people: 11600, energy: 47 },
      evening: { heat: 77, people: 18900, energy: 63 },
      night: { heat: 69, people: 14800, energy: 58 }
    }
  },
  {
    id: 'station',
    name: '交通枢纽',
    x: 6,
    z: 2,
    width: 3.8,
    depth: 2.6,
    baseHeight: 1.4,
    metrics: {
      morning: { heat: 91, people: 33800, energy: 73 },
      noon: { heat: 74, people: 22100, energy: 65 },
      evening: { heat: 96, people: 35600, energy: 78 },
      night: { heat: 52, people: 10100, energy: 46 }
    }
  },
  {
    id: 'innovation',
    name: '创新园区',
    x: -1,
    z: 4,
    width: 4.2,
    depth: 3.4,
    baseHeight: 1.6,
    metrics: {
      morning: { heat: 66, people: 13200, energy: 59 },
      noon: { heat: 84, people: 21400, energy: 81 },
      evening: { heat: 70, people: 15900, energy: 72 },
      night: { heat: 35, people: 4300, energy: 32 }
    }
  },
  {
    id: 'market',
    name: '活力商业街',
    x: -7,
    z: 4,
    width: 3,
    depth: 2.7,
    baseHeight: 1,
    metrics: {
      morning: { heat: 43, people: 7600, energy: 37 },
      noon: { heat: 79, people: 19800, energy: 66 },
      evening: { heat: 92, people: 28600, energy: 76 },
      night: { heat: 81, people: 20700, energy: 69 }
    }
  },
  {
    id: 'park',
    name: '城市公园',
    x: 7,
    z: -5,
    width: 2.8,
    depth: 3.2,
    baseHeight: 0.6,
    metrics: {
      morning: { heat: 38, people: 6200, energy: 24 },
      noon: { heat: 45, people: 8100, energy: 28 },
      evening: { heat: 64, people: 12600, energy: 33 },
      night: { heat: 29, people: 2800, energy: 18 }
    }
  }
];

export const flowRoutes = [
  { id: 'north-south', points: [[-9, 0.05, -8], [-9, 0.05, 8], [9, 0.05, 8]], intensity: 0.9 },
  { id: 'east-west', points: [[-10, 0.05, 0], [0, 0.05, 0], [10, 0.05, 0]], intensity: 0.75 },
  { id: 'station-loop', points: [[6, 0.05, 2], [2, 0.05, 2], [-1, 0.05, 4], [-7, 0.05, 4]], intensity: 0.62 }
];
