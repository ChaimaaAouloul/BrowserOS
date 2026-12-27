// i18n: all
export interface Part {
  id: string;
  name: string;
  layer: 'organs' | 'bones';
  /** SVG paths in a 200×440 box, seen from the front. */
  d: string[];
  color: string;
  does: string;
  fact: string;
}
const o = (id: string, name: string, color: string, d: string[], does: string, fact: string): Part => ({
  id,
  name,
  layer: 'organs',
  color,
  d,
  does,
  fact,
});
const b = (id: string, name: string, d: string[], does: string, fact: string): Part => ({
  id,
  name,
  layer: 'bones',
  color: '#efe4c8',
  d,
  does,
  fact,
});
/** Mirrors an absolute path around the middle of the body (x = 100). */
export const mirror = (d: string) =>
  d.replace(
    /(-?[\d.]+)[ ,](-?[\d.]+)/g,
    (_, x: string, y: string) => `${Math.round((200 - Number(x)) * 10) / 10} ${y}`,
  );
const both = (d: string) => [d, mirror(d)];
const HALF =
  'M100 8 C84 8 77 20 78 35 C78 46 82 53 87 58 L87 72 C80 79 62 79 54 85 C46 91 44 104 43 118 L36 164 L26 212 C22 220 20 230 24 237 C28 243 36 240 37 230 L40 214 L54 170 L62 130 L64 176 C61 192 58 206 59 222 L64 292 C61 314 63 330 67 350 L72 404 C69 414 60 420 61 426 C63 431 86 431 90 426 C93 418 90 410 90 402 L94 350 C96 330 95 316 95 300 L99 232 L100 232';
export const BODY = `${HALF} Z ${mirror(HALF)} Z`;

export const PARTS: Part[] = [
  o(
    'brain',
    'Brain',
    '#e6a0a4',
    [
      'M100 14 C88 13 82 21 83 31 C83 38 90 40 96 39 L100 42 L104 39 C110 40 117 38 117 31 C118 21 112 13 100 14 Z',
    ],
    'Thinks, remembers, feels, and steers the rest of the body.',
    'It weighs about 1.4 kg and uses around a fifth of your energy.',
  ),
  o(
    'trachea',
    'Windpipe',
    '#c9d3d6',
    ['M97 58 L103 58 L103 98 L111 106 L108 109 L100 102 L92 109 L89 106 L97 98 Z'],
    'Carries air from the throat to the lungs.',
    'Rings of cartilage keep it open.',
  ),
  o(
    'lungs',
    'Lungs',
    '#e79a8c',
    [
      'M92 92 C82 88 72 104 69 124 C67 138 67 148 72 150 C80 151 90 146 94 142 L95 112 Z',
      'M108 92 C118 88 128 104 131 124 C133 138 133 148 128 150 C120 151 114 146 112 138 L105 126 L105 112 Z',
    ],
    'Take oxygen from the air and give back carbon dioxide.',
    'You breathe roughly 20,000 times a day.',
  ),
  o(
    'heart',
    'Heart',
    '#c8443c',
    [
      'M99 118 C104 112 113 114 115 121 C117 131 110 141 105 146 C97 141 92 133 94 124 C95 120 97 118 99 118 Z',
    ],
    'Pumps blood around the whole body.',
    'It beats about 100,000 times a day.',
  ),
  o(
    'liver',
    'Liver',
    '#9c4a36',
    ['M68 156 C76 149 98 150 112 155 C108 163 98 166 92 172 C84 178 72 177 69 170 Z'],
    'Cleans the blood, stores energy and helps to digest fat.',
    'It can grow back after part of it is removed.',
  ),
  o(
    'stomach',
    'Stomach',
    '#e0a35c',
    [
      'M104 160 C112 154 126 155 128 164 C130 176 118 186 104 184 C100 183 99 178 103 177 C109 176 111 170 104 160 Z',
    ],
    'Breaks food down with acid and strong muscles.',
    'Its lining renews itself every few days, so the acid does not harm it.',
  ),
  o(
    'spleen',
    'Spleen',
    '#8a4f74',
    ['M127 156 C134 156 135 168 130 174 C127 172 131 163 127 156 Z'],
    'Filters old blood cells and helps to fight infection.',
    'You can live without it, as other organs take over its work.',
  ),
  o(
    'pancreas',
    'Pancreas',
    '#f0c76f',
    ['M86 187 C94 180 110 186 122 181 C120 189 106 192 88 192 Z'],
    'Makes insulin and juices that digest food.',
    'Insulin keeps the sugar in your blood in balance.',
  ),
  o(
    'kidneys',
    'Kidneys',
    '#a94f45',
    [
      'M74 180 C68 180 67 194 73 198 C78 198 79 192 77 189 C80 186 79 180 74 180 Z',
      'M126 177 C132 177 133 191 127 195 C122 195 121 189 123 186 C120 183 121 177 126 177 Z',
    ],
    'Filter the blood and make urine.',
    'All your blood passes through them many times a day.',
  ),
  o(
    'large-intestine',
    'Large intestine',
    '#d98a72',
    [
      'M70 226 L70 202 C70 196 76 195 82 196 L118 196 C126 195 130 197 130 203 L130 226 C129 234 116 232 107 237 L104 233 C110 226 121 228 122 222 L122 206 C120 203 116 204 112 204 L86 204 C80 203 78 205 78 209 L78 226 C77 232 71 232 70 226 Z',
    ],
    'Takes water back from what is left of your food.',
    'It is about 1.5 metres long and home to trillions of bacteria.',
  ),
  o(
    'small-intestine',
    'Small intestine',
    '#efb3a0',
    [
      'M82 208 C90 204 110 204 118 208 C121 214 119 222 113 224 C106 229 94 231 86 227 C79 222 79 213 82 208 Z',
    ],
    'Takes the nutrients out of your food.',
    'Although narrow, it is around 6 metres long.',
  ),
  o(
    'bladder',
    'Bladder',
    '#e8cf7a',
    ['M91 238 C94 233 106 233 109 238 C110 246 105 250 100 250 C95 250 90 246 91 238 Z'],
    'Stores urine until you go to the toilet.',
    'It stretches like a balloon and holds about half a litre.',
  ),
  b(
    'skull',
    'Skull',
    [
      'M100 10 C86 10 80 20 81 32 C81 38 84 40 87 43 L89 53 C94 57 106 57 111 53 L113 43 C116 40 119 38 119 32 C120 20 114 10 100 10 Z M91 31 A4.500 4.500 0 1 0 91 40 A4.500 4.500 0 1 0 91 31 Z M109 31 A4.500 4.500 0 1 0 109 40 A4.500 4.500 0 1 0 109 31 Z',
    ],
    'Protects the brain and shapes the face.',
    'It is made of 22 bones, and only the jaw can move.',
  ),
  b(
    'clavicle',
    'Collarbone',
    both('M96 80 C84 76 74 84 60 82 L60 86 C74 88 84 82 96 85 Z'),
    'Holds the shoulder away from the chest.',
    'It is one of the bones people break most often.',
  ),
  b(
    'ribs',
    'Ribs',
    [92, 101, 110, 119, 128, 137].flatMap((y, i) =>
      both(
        `M96 ${y} C84 ${y - 3} 73 ${y + 4} ${69 - (i > 3 ? -1 : 0)} ${y + 13} L72 ${y + 15} C76 ${y + 8} 85 ${y + 2} 96 ${y + 4} Z`,
      ),
    ),
    'Form a cage around the heart and lungs.',
    'Most people have 12 pairs.',
  ),
  b(
    'sternum',
    'Breastbone',
    ['M96 84 L104 84 L103 134 L100 142 L97 134 Z'],
    'Joins the ribs at the front of the chest.',
    'Doctors press here to give heart massage.',
  ),
  b(
    'spine',
    'Spine',
    [146, 155, 164, 173, 182, 191, 200]
      .map((y) => `M94 ${y} L106 ${y} L107 ${y + 6} L93 ${y + 6} Z`)
      .concat([60, 67, 74].map((y) => `M96 ${y} L104 ${y} L105 ${y + 5} L95 ${y + 5} Z`)),
    'Holds you upright and protects the nerves inside it.',
    'You are slightly taller in the morning than in the evening.',
  ),
  b(
    'pelvis',
    'Pelvis',
    [
      'M94 210 L106 210 C116 200 130 202 134 212 C134 224 124 230 120 240 C114 246 106 242 100 240 C94 242 86 246 80 240 C76 230 66 224 66 212 C70 202 84 200 94 210 Z M100 220 C92 220 88 226 90 232 C94 237 106 237 110 232 C112 226 108 220 100 220 Z',
    ],
    'Carries the weight of the upper body to the legs.',
    'It starts as several bones that join together as you grow up.',
  ),
  b(
    'humerus',
    'Humerus',
    both(
      'M50 90 C55 87 60 91 58 97 L54 146 C57 150 54 154 50 153 C45 153 44 149 47 145 L48 98 C46 95 47 92 50 90 Z',
    ),
    'The upper arm bone, from shoulder to elbow.',
    'The “funny bone” is really a nerve that runs along it.',
  ),
  b(
    'radius',
    'Radius',
    both('M45 157 L49 157 L40 210 L36 209 Z'),
    'The forearm bone on the thumb side.',
    'It turns around the ulna when you rotate your hand.',
  ),
  b(
    'ulna',
    'Ulna',
    both('M51 156 L55 158 L45 211 L42 210 Z'),
    'The forearm bone on the side of the little finger.',
    'Its upper end is the point of your elbow.',
  ),
  b(
    'hand',
    'Hand bones',
    both(
      'M33 213 L43 215 L38 226 L36 240 L33 240 L32 229 L30 241 L27 240 L28 228 L25 236 L23 235 L25 224 L21 229 L20 227 L27 216 Z',
    ),
    'Let you grip, write and play the piano.',
    'Each hand has 27 bones.',
  ),
  b(
    'femur',
    'Thigh bone',
    both(
      'M72 226 C78 223 81 228 80 234 L82 292 C87 297 84 304 78 303 C71 304 68 298 72 292 L72 240 C68 238 68 229 72 226 Z',
    ),
    'Carries your weight from the hip to the knee.',
    'It is the longest and strongest bone in the body.',
  ),
  b(
    'patella',
    'Kneecap',
    both('M74 305 C79 302 84 305 83 311 C82 317 75 317 73 311 Z'),
    'Protects the knee and gives the leg more strength.',
    'Babies are born with kneecaps of soft cartilage.',
  ),
  b(
    'tibia',
    'Shinbone',
    both('M75 319 L86 319 L84 330 L85 402 L79 402 L79 332 Z'),
    'The larger bone of the lower leg.',
    'You can feel its front edge just under the skin.',
  ),
  b(
    'fibula',
    'Calf bone',
    both('M69 322 L73 321 L75 402 L71 402 Z'),
    'The thin bone on the outside of the lower leg.',
    'It ends in the bump on the outside of your ankle.',
  ),
  b(
    'foot',
    'Foot bones',
    both('M72 405 L87 405 L88 418 L86 426 L64 426 L66 420 Z'),
    'Carry you, and spring back with every step.',
    'Your two feet hold about a quarter of all your bones.',
  ),
];
