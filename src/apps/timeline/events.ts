// i18n: all
export interface Moment {
  /** Negative years are before our era. */
  year: number;
  /** Shown instead of the bare year when the date is approximate. */
  when?: string;
  what: string;
  more: string;
  tag: Tag;
}
export const TAGS = { science: '#3c7f9c', culture: '#b8653a', people: '#55804a', space: '#5f5a96' } as const;
export type Tag = keyof typeof TAGS;
const e = (year: number, tag: Tag, what: string, more: string, when?: string): Moment => ({
  year,
  tag,
  what,
  more,
  when,
});
export const EVENTS: Moment[] = [
  e(
    -3200,
    'culture',
    'Writing appears in Mesopotamia',
    'People press signs into wet clay to keep accounts.',
    'Around 3200 BCE',
  ),
  e(
    -2560,
    'culture',
    'The Great Pyramid is built',
    'It stays the tallest building made by people for more than 3,000 years.',
    'Around 2560 BCE',
  ),
  e(-776, 'culture', 'First recorded Olympic Games', 'Runners compete at Olympia in Greece.', '776 BCE'),
  e(-508, 'people', 'Athens tries democracy', 'Male citizens vote on laws themselves.', 'Around 508 BCE'),
  e(
    -240,
    'science',
    'Eratosthenes measures the Earth',
    'He compares shadows in two Egyptian cities.',
    'Around 240 BCE',
  ),
  e(79, 'people', 'Vesuvius buries Pompeii', 'Ash preserves the Roman town for centuries.', '79'),
  e(105, 'science', 'Paper is described in China', 'Cai Lun reports an improved way to make it.', '105'),
  e(
    820,
    'science',
    'Al-Khwarizmi writes on algebra',
    'The word algebra comes from the title of his book.',
    'Around 820',
  ),
  e(
    859,
    'culture',
    'Al-Qarawiyyin opens in Fez',
    'It grows into one of the oldest universities still at work.',
    '859',
  ),
  e(1088, 'culture', 'Teaching begins in Bologna', 'It becomes the oldest university in Europe.', '1088'),
  e(1215, 'people', 'Magna Carta is sealed', 'An English king accepts that the law stands above him.'),
  e(1325, 'people', 'Ibn Battuta sets out from Tangier', 'He travels for almost thirty years.'),
  e(
    1440,
    'science',
    'Gutenberg prints with movable type',
    'Books in Europe become far cheaper.',
    'Around 1440',
  ),
  e(
    1492,
    'people',
    'Columbus reaches the Caribbean',
    'Lasting contact begins between Europe and the Americas, with terrible losses for the people living there.',
  ),
  e(1503, 'culture', 'Leonardo starts the Mona Lisa', 'He keeps working on it for years.', 'Around 1503'),
  e(1543, 'space', 'Copernicus puts the Sun in the centre', 'His book moves the Earth out of the middle.'),
  e(1610, 'space', 'Galileo sees the moons of Jupiter', 'Proof that not everything circles the Earth.'),
  e(1687, 'science', 'Newton explains gravity', 'The same law moves apples and planets.'),
  e(1769, 'science', 'Watt patents a better steam engine', 'Factories and railways follow.'),
  e(1789, 'people', 'The French Revolution begins', 'A crowd storms the Bastille on 14 July.'),
  e(1796, 'science', 'Jenner tries the first vaccine', 'It protects against smallpox.'),
  e(1804, 'people', 'Haiti becomes independent', 'People who had been enslaved win their own state.'),
  e(1824, 'culture', 'Beethoven presents his ninth symphony', 'He is almost completely deaf.'),
  e(1843, 'science', 'Ada Lovelace publishes a program', 'It is meant for a machine that is never finished.'),
  e(1859, 'science', 'Darwin publishes On the Origin of Species', 'It explains how life changes over time.'),
  e(1876, 'science', 'Bell patents the telephone', 'Voices travel along a wire.'),
  e(1889, 'culture', 'The Eiffel Tower opens', 'It was meant to stand for only twenty years.'),
  e(1893, 'people', 'Women win the vote in New Zealand', 'It is the first self-governing country to do so.'),
  e(1903, 'science', 'The Wright brothers fly', 'The first flight lasts 12 seconds.'),
  e(1905, 'science', 'Einstein publishes special relativity', 'Time does not run the same for everyone.'),
  e(1912, 'people', 'The Titanic sinks', 'It strikes an iceberg on its first voyage.'),
  e(1914, 'people', 'The First World War begins', 'It lasts until November 1918.'),
  e(1928, 'science', 'Fleming notices penicillin', 'Mould kills the bacteria in a forgotten dish.'),
  e(1939, 'people', 'The Second World War begins', 'It ends in 1945 after tens of millions of deaths.'),
  e(1945, 'people', 'The United Nations is founded', 'Fifty-one countries are the first members.'),
  e(1953, 'science', 'The shape of DNA is found', 'Rosalind Franklin’s X-ray picture is a key clue.'),
  e(1957, 'space', 'Sputnik circles the Earth', 'The first satellite sends a simple beep.'),
  e(1961, 'space', 'Yuri Gagarin goes to space', 'He is back on Earth in under two hours.'),
  e(
    1963,
    'people',
    'Martin Luther King shares his dream',
    'About 250,000 people have marched on Washington.',
  ),
  e(1969, 'space', 'People walk on the Moon', 'Neil Armstrong and Buzz Aldrin land with Apollo 11.'),
  e(1977, 'space', 'The Voyager probes leave', 'Both are still travelling, now between the stars.'),
  e(1980, 'science', 'Smallpox is declared gone', 'It is the first human disease to be wiped out.'),
  e(1989, 'people', 'The Berlin Wall falls', 'Germany is one country again a year later.'),
  e(1990, 'space', 'The Hubble telescope is launched', 'It sees some of the oldest galaxies.'),
  e(1991, 'science', 'The web opens to the public', 'Tim Berners-Lee puts the first website online.'),
  e(
    1994,
    'people',
    'Nelson Mandela becomes president',
    'It follows the first election in South Africa open to everyone.',
  ),
  e(1997, 'culture', 'The first Harry Potter book appears', 'The first print run is 500 copies.'),
  e(2001, 'culture', 'Wikipedia starts', 'Anyone may write in it.'),
  e(2003, 'science', 'The human genome is read', 'The work took thirteen years.'),
  e(2007, 'science', 'The first iPhone goes on sale', 'Phones become pocket computers.'),
  e(2012, 'science', 'The Higgs boson is found', 'Physicists had predicted it in 1964.'),
  e(
    2015,
    'science',
    'Gravitational waves are detected',
    'Two black holes had merged over a billion years ago.',
  ),
  e(2019, 'space', 'First picture of a black hole', 'It sits in the galaxy M87.'),
  e(2021, 'space', 'A helicopter flies on Mars', 'Ingenuity rises three metres in the thin air.'),
  e(2022, 'space', 'The Webb telescope shows its first pictures', 'It sees in infrared light.'),
];
export const label = (m: Moment) => m.when ?? String(m.year);
