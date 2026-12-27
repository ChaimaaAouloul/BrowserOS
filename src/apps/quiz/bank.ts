// i18n: lines
import { tr } from '@/i18n';

/** Question | right answer | three wrong answers | note */
const RAW: Record<string, string> = {
  Science: `What gas do plants take in to make food?|Carbon dioxide|Oxygen|Nitrogen|Helium|They give oxygen back.
What is the hardest natural material?|Diamond|Quartz|Granite|Steel|It is made of pure carbon.
How long does sunlight take to reach the Earth?|About 8 minutes|About 8 seconds|About 8 hours|It is instant|The Sun is roughly 150 million kilometres away.
What do bees collect from flowers to make honey?|Nectar|Pollen|Sap|Dew|Pollen is their protein, nectar becomes honey.
At sea level, water boils at what temperature?|100 °C|90 °C|120 °C|80 °C|On high mountains it boils at a lower temperature.
Which part of the atom has a negative charge?|Electron|Proton|Neutron|Nucleus|Protons are positive and neutrons have no charge.
What does DNA mainly do?|Stores instructions for living things|Carries oxygen|Digests food|Makes sound|Almost every cell in your body holds a copy.
Which travels fastest?|Light|Sound|A bullet|A passenger jet|Light covers about 300,000 kilometres in a second.
What force keeps your feet on the ground?|Gravity|Friction|Magnetism|Pressure|It also holds the Moon in its orbit.
What is table salt made of?|Sodium and chlorine|Carbon and oxygen|Iron and sulfur|Calcium and hydrogen|Its chemical name is sodium chloride.
What unit measures electric current?|Ampere|Volt|Watt|Ohm|Volts measure the push behind the current.
What instrument measures air pressure?|Barometer|Thermometer|Hygrometer|Seismograph|Falling pressure often means bad weather.`,
  Space: `Which planet is the largest?|Jupiter|Saturn|Neptune|Earth|More than a thousand Earths would fit inside.
Which planet is closest to the Sun?|Mercury|Venus|Mars|Earth|Even so, Venus is hotter.
What is the Sun?|A star|A planet|A comet|A moon|It is an ordinary star that happens to be close.
Who was the first person in space?|Yuri Gagarin|Neil Armstrong|Valentina Tereshkova|John Glenn|He circled the Earth once in 1961.
In which year did people first walk on the Moon?|1969|1959|1975|1981|Neil Armstrong and Buzz Aldrin landed with Apollo 11.
What is our galaxy called?|The Milky Way|Andromeda|The Whirlpool|Orion|It holds at least 100 billion stars.
Which planet turns on its side?|Uranus|Mars|Jupiter|Mercury|Its axis is tilted by about 98 degrees.
What causes the phases of the Moon?|How much of its sunlit side we see|The shadow of the Earth|Clouds|The Moon changing size|The shadow of the Earth causes an eclipse instead.
Which planet has the tallest known volcano?|Mars|Earth|Venus|Mercury|Olympus Mons is more than twice as high as Everest.
What is a light-year?|A distance|A time|A speed|A brightness|It is how far light travels in one year.`,
  History: `Which city was buried by Vesuvius in the year 79?|Pompeii|Athens|Carthage|Troy|The ash kept streets and houses in place.
Who painted the Mona Lisa?|Leonardo da Vinci|Michelangelo|Raphael|Rembrandt|It hangs in the Louvre in Paris.
In which year did the Berlin Wall fall?|1989|1979|1991|1969|Germany was one country again a year later.
Who was the first woman to win a Nobel Prize?|Marie Curie|Ada Lovelace|Rosalind Franklin|Mother Teresa|She won in physics, then again in chemistry.
What did Johannes Gutenberg bring to Europe?|Printing with movable type|The telescope|Gunpowder|Paper money|Books became far cheaper to make.
Which ship sank on its first voyage in 1912?|Titanic|Lusitania|Bismarck|Mayflower|It struck an iceberg in the North Atlantic.
Which people built Machu Picchu?|The Inca|The Maya|The Aztec|The Olmec|It stands high in the Andes of Peru.
Where were the first Olympic Games held?|Greece|Italy|Egypt|Turkey|They took place at Olympia.
Which university, founded in 859, is among the oldest in the world?|Al-Qarawiyyin in Fez|Oxford|Bologna|Harvard|Tradition says Fatima al-Fihri founded it.
Who wrote the first program meant for a machine?|Ada Lovelace|Alan Turing|Grace Hopper|Bill Gates|She published it in 1843, for a computer that was never finished.
Which wall was built to protect northern China?|The Great Wall|Hadrian’s Wall|The Wailing Wall|The Berlin Wall|It was built and rebuilt over many centuries.`,
  Nature: `Which animal is the largest that has ever lived?|Blue whale|African elephant|Megalodon|Giant squid|It can be about 30 metres long.
Which bird cannot fly?|Ostrich|Albatross|Swift|Condor|It runs faster than any other bird instead.
How many legs does a spider have?|8|6|10|12|Insects have six.
Which animal sleeps hanging upside down?|Bat|Sloth bear|Owl|Koala|Its feet lock, so it does not get tired.
What is a group of wolves called?|A pack|A herd|A flock|A school|Fish swim in schools.
Which is the fastest land animal?|Cheetah|Lion|Horse|Gazelle|It reaches about 100 km/h, but only briefly.
What do pandas eat almost all day?|Bamboo|Fish|Honey|Grass|They need many kilos of it a day.
Which mammal can truly fly?|Bat|Flying squirrel|Colugo|Lemur|The others only glide.
Which tree drops its needles in autumn?|Larch|Pine|Spruce|Fir|It is a conifer that is not evergreen.
How many hearts does an octopus have?|3|1|2|5|Two of them serve the gills.
What do caterpillars turn into?|Butterflies and moths|Beetles|Dragonflies|Worms|The change happens inside a pupa.
Which animals build dams?|Beavers|Otters|Badgers|Moles|The pond keeps their home safe.`,
  Arts: `How many keys does a standard piano have?|88|76|64|100|There are 52 white and 36 black keys.
Who wrote Romeo and Juliet?|William Shakespeare|Charles Dickens|Jane Austen|Molière|It was written in the 1590s.
Which colours mix to make green paint?|Blue and yellow|Red and blue|Red and yellow|Blue and white|On screens, green is itself a basic colour.
Who painted The Starry Night?|Vincent van Gogh|Claude Monet|Pablo Picasso|Paul Cézanne|He painted it in 1889.
How many strings does a violin have?|4|5|6|8|They are tuned to G, D, A and E.
In which country did origami grow into an art?|Japan|India|France|Mexico|The word means folding paper.
Which composer kept writing after losing his hearing?|Beethoven|Mozart|Bach|Vivaldi|He was almost completely deaf when he wrote his ninth symphony.
What is a sculpture carved from, if it is Michelangelo’s David?|Marble|Bronze|Wood|Clay|It is more than five metres tall.
What do you call a poem with 5, 7 and 5 syllables?|Haiku|Sonnet|Limerick|Ode|The form comes from Japan.
Which wind instrument uses a slide?|Trombone|Trumpet|Oboe|Flute|Moving the slide changes the length of the tube.`,
};
export interface Item {
  ask: string;
  answer: string;
  wrong: string[];
  note: string;
}
export const BANK: Record<string, Item[]> = Object.fromEntries(
  Object.entries(RAW).map(([k, v]) => [
    k,
    v.split('\n').map((l) => {
      const p = tr(l).split('|');
      return { ask: p[0], answer: p[1], wrong: p.slice(2, 5), note: p[5] };
    }),
  ]),
);
