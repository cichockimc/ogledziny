// Ceny i usterki są fikcją na potrzeby gry.
export const ASKING_PRICE = 185000;

// axis w lokalnym układzie węzła, angle w radianach
export const PANELS = {
  hood: { node: 'BodyHood', axis: [1, 0, 0], angle: 0.9, openMsg: 'Maska otwarta', closeMsg: 'Maska zamknięta' },
  doorL: { node: 'BodyDoorLColor1', axis: [1, 0, 0], angle: 0.9, openMsg: 'Drzwi otwarte', closeMsg: 'Drzwi zamknięte' },
  doorR: { node: 'BodyDoorRColor1', axis: [1, 0, 0], angle: 0.9, openMsg: 'Drzwi otwarte', closeMsg: 'Drzwi zamknięte' },
  rear: { node: 'BodyRearPanelsColor1', axis: [1, 0, 0], angle: -0.62, openMsg: 'Tył otwarty', closeMsg: 'Tył zamknięty' },
};

export const FAULTS = [
  {
    id: 'oil', type: 'floor', kind: 'oil', under: 'Engine', offset: [0.3, 0, 0.52], size: 0.95, radius: 0.4,
    name: 'Plama oleju pod silnikiem', cost: 6500,
    desc: 'Świeża, tłusta kałuża. Uszczelniacz wału albo miska olejowa.',
    where: 'na podłodze pod przodem auta',
  },
  {
    id: 'rust', type: 'cast', kind: 'rust', origin: [3, 0.97, -1.3], dir: [-1, -0.05, 0], filter: 'Body', size: 0.3, radius: 0.2,
    name: 'Rdza na tylnym błotniku', cost: 9000,
    desc: 'Bąble pod lakierem. Pod spodem będzie gorzej niż na wierzchu.',
    where: 'nisko na tylnym błotniku',
  },
  {
    id: 'scratch', type: 'cast', kind: 'scratch', origin: [-3, 0.62, 0.35], dir: [1, 0, 0], size: 0.42, radius: 0.22,
    name: 'Rysa na drzwiach', cost: 3500,
    desc: 'Ktoś przejechał kluczem. Do lakierowania cały element.',
    where: 'na drzwiach, na wysokości klamki',
  },
  {
    id: 'crack', type: 'cast', kind: 'crack', target: 'BodyWindshield', aim: [0.38, 0, 0], from: [0, 1.4, 0.9], filter: 'BodyWindshield$', size: 0.44, radius: 0.22,
    name: 'Pęknięta szyba czołowa', cost: 4200,
    desc: 'Odprysk z pajączkiem. Przeglądu z tym nie przejdzie.',
    where: 'na szybie czołowej',
  },
  {
    id: 'coolant', type: 'cast', kind: 'coolant', target: 'Engine', aim: [-0.2, 0, 0], from: [0, 1.2, 0], filter: 'Engine', size: 0.3, radius: 0.22, needs: 'hood',
    name: 'Wyciek płynu chłodniczego', cost: 5200,
    desc: 'Zielony zaciek na silniku. Pompa wody albo przewód.',
    where: 'pod maską, na silniku',
  },
  {
    id: 'water', type: 'cast', kind: 'water', origin: [0.36, 1.6, -0.66], dir: [0, -1, 0], filter: 'InteriorFloormats|InteriorFloor', size: 0.34, radius: 0.24, needs: 'rear',
    name: 'Mokry dywanik za fotelem', cost: 2800,
    desc: 'Kałuża pod tylną klapą. Uszczelka przepuszcza.',
    where: 'za fotelami, po otwarciu tyłu',
  },
  {
    id: 'dash', type: 'cast', kind: 'dash', target: 'InteriorSteeringDash', aim: [0, 0, 0], from: [0, 0.12, -0.6], filter: 'InteriorSteeringDash$', size: 0.085, radius: 0.13,
    name: 'Świeci kontrolka silnika', cost: 7800,
    desc: 'Pomarańczowy „check engine”. Sprzedający mówi, że to czujnik.',
    where: 'na zegarach, przed kierownicą',
  },
  {
    id: 'disc', type: 'material', node: 'WheelFrontRBrakeDisc', radius: 0.24,
    name: 'Skorodowana tarcza hamulcowa', cost: 3900,
    desc: 'Ruda i wżerami. Auto długo stało albo hamuje jedną stroną.',
    where: 'za felgą przedniego koła',
  },
];
