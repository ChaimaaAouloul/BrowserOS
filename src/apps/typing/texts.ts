// i18n: all
export const TEXTS = [
  'The ferry left before sunrise, and the whole island seemed to be asleep except for one baker who waved from an open door.',
  'A good map does not show everything. It leaves out what you do not need, so that the path you want is easy to see.',
  'My grandmother kept buttons in a tin box. Each one had a story, and she could tell you which coat it came from.',
  'Rain had been falling since noon, soft and steady, and the garden drank it slowly while the snails went travelling.',
  'If you want to learn a new instrument, play it badly every day. After a month you will play it a little less badly.',
  'The library smelled of paper and floor wax. In the last row, someone had left a note inside a book about whales.',
  'Bread needs four things: flour, water, salt and time. Most mistakes come from being in a hurry with the last one.',
  'Somewhere above the clouds the sky is always clear. Pilots know this, and they sound calm on the radio for a reason.',
  'We built the treehouse from old doors. It had five ways in, no windows, and a rule that adults must knock first.',
  'The night train crossed three countries. I slept through two of them and woke to mountains the colour of plums.',
  'Every chess player remembers one game they should have won, and can still describe the move that lost it.',
  'Octopuses have three hearts and blue blood. They can also open jars, which seems like the more useful talent.',
];
export const LESSONS: Record<string, { keys: string; words?: boolean }> = {
  'Home row, left': { keys: 'asdf' },
  'Home row, right': { keys: 'jkl;' },
  'Home row': { keys: 'asdfghjkl' },
  'Top row': { keys: 'qwertyuiop' },
  'Bottom row': { keys: 'zxcvbnm' },
  'All letters': { keys: 'abcdefghijklmnopqrstuvwxyz', words: true },
  Numbers: { keys: '1234567890' },
};
