import type { Book } from '@/lib/epub';

const p = (s: string) =>
  s
    .trim()
    .split('\n')
    .map((l) => `<p>${l.trim()}</p>`)
    .join('');
/** Original story written for BrowserOS, so the shelf is never empty. */
export const SAMPLE: Book = {
  title: 'The Lamp Keeper',
  author: 'A short story',
  urls: [],
  chapters: [
    {
      title: '1. The last boat',
      path: '1',
      html:
        '<h2>1. The last boat</h2>' +
        p(`The last boat of the season left at four, and Ines did not take it.
        She stood on the jetty with one bag and a letter in her coat, and watched the ferry become a white mark, then a grey one, then nothing. The island had eleven houses. Smoke rose from three of them.
        The letter was from her great-uncle, whom she had met twice. It was short. The lamp needs someone until spring, he had written. You always asked good questions. The key is under the blue pot.
        There were six blue pots. The key was under the last.
        Inside, the lighthouse smelled of oil, salt and old paper. A table, a bed, a stove, a shelf of notebooks. On the wall somebody had painted, in careful letters: Light it at dusk. Write down what you see. That is the whole job.
        Ines lit the stove first, because she was cold, and then climbed the ninety-two steps, because it was dusk.`),
    },
    {
      title: '2. What the notebooks said',
      path: '2',
      html:
        '<h2>2. What the notebooks said</h2>' +
        p(`She had expected ships.
        The first notebook began in 1911, and there were ships in it, with their names and the direction of the wind. But the keeper before her great-uncle had also written: Tonight the baker walked home the long way. Tonight no one walked. Tonight two children counted stars and quarrelled at four hundred.
        The later books were the same. Snow on the north side only. A dog has decided to live with the Morels. Heard singing, could not find it.
        Ines read until the stove went out. Then she took the newest notebook, which was half empty, and held the pen over it for a long time.
        Wind from the west, she wrote. One window lit in the third house. Someone in there is awake as well.`),
    },
    {
      title: '3. The third house',
      path: '3',
      html:
        '<h2>3. The third house</h2>' +
        p(`The window was lit the next night, and the next. On the fifth day Ines carried a jar of her great-uncle’s plums across the field and knocked.
        The woman who opened was perhaps eighty, with paint on both sleeves. “You are late,” she said. “He always came on the second day.”
        Her name was Odile. She painted the sea at night, which she said was the only time it stood still for her. All the pictures were dark, and in every one of them, somewhere near the edge, was a small yellow point.
        “That is you,” said Odile. “Well. That is the lamp. But somebody has to be holding it.”
        They ate the plums with spoons, straight from the jar.`),
    },
    {
      title: '4. The night it went dark',
      path: '4',
      html:
        '<h2>4. The night it went dark</h2>' +
        p(`In February a storm took the power, the telephone and the roof of the boathouse. A little after ten it took the lamp too.
        Ines climbed the ninety-two steps with a torch between her teeth. The glass was whole. The motor was not. She tried everything she knew, and then everything the notebooks knew, and the sea went on shouting in the dark.
        When she looked down there was a light in the third house. Then one in the fifth. Then somebody came out with a lantern and stood on the jetty, and somebody else stood beside them, and slowly, along the whole shore, there was a crooked line of small lights, held up by people in their nightclothes.
        They stayed until morning. No ship came by. It did not seem to matter to anyone.
        Ines wrote it all down. It took nine pages.`),
    },
    {
      title: '5. Spring',
      path: '5',
      html:
        '<h2>5. Spring</h2>' +
        p(`The first boat of the season came on a Tuesday, with flour, nails and a young man who was to take over the lamp.
        He had one bag. He looked at the tower, and then at the eleven houses, and Ines saw him count the smoke.
        “Is there much to learn?” he asked.
        She thought about it. She thought about the plums, and the crooked line of lights, and the dog who had lately moved from the Morels to the baker.
        “Light it at dusk,” said Ines. “Write down what you see.” She put the key in his hand. “And go to the third house on the second day. She does not like it when you are late.”
        Then she picked up her bag, and did not take the boat, but walked across the field to the house next to Odile’s, which had been empty for years, and had a very good view of the light.`),
    },
  ],
};
