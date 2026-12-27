// i18n: all
/** Only words that people read, with the names of the layouts as keys: everything else here is translated. */
export type Layout = 'Title' | 'Text' | 'Two columns' | 'Picture' | 'Number' | 'Quote' | 'Chapter' | 'Empty';
export const TEXTS: Record<Layout, string[]> = {
  Title: ['Title of the presentation', 'Who, where and when'],
  Text: ['One idea for this slide', 'A first point\nA second point\nA third point'],
  'Two columns': [
    'Two sides',
    'On one hand\nWhat speaks for it',
    'On the other hand\nWhat speaks against it',
  ],
  Picture: ['Show it', 'Say in a few words what the picture shows.'],
  Number: ['75%', 'What this number means'],
  Quote: ['A sentence worth a whole slide.', 'Who said it'],
  Chapter: ['Next chapter'],
  Empty: [],
};
export const OUTLINES: Record<string, Partial<Record<Layout, string[]>>[]> = {
  'Empty presentation': [{ Title: ['Title of the presentation', 'Who, where and when'] }],
  'Present a project': [
    { Title: ['Name of the project', 'Your name, the date'] },
    { Text: ['The problem', 'Who has it\nHow often it happens\nWhat it costs them'] },
    { Picture: ['Our idea', 'One sentence that a neighbour would understand.'] },
    { 'Two columns': ['What it is', 'What we do\nWhat we do first', 'What we leave out\nWhat can wait'] },
    { Number: ['3', 'months until the first people use it'] },
    { Text: ['What we need', 'People\nTime\nA decision by Friday'] },
  ],
  'Give a lesson': [
    { Title: ['Subject of the lesson', 'Class and date'] },
    { Text: ['What we will learn', 'A new word\nHow it works\nWhere we see it'] },
    { Picture: ['An example', 'Look closely. What do you notice?'] },
    { Chapter: ['Your turn'] },
    { Text: ['To do in pairs', 'Read the question\nTry on your own\nCompare your answers'] },
    { Quote: ['The one thing to remember from today.', 'Say it in your own words'] },
  ],
  'Tell a trip': [
    { Title: ['Where we went', 'With whom, and when'] },
    { Picture: ['The first day', 'What surprised us.'] },
    { Picture: ['The best place', 'Why we would go back.'] },
    { Number: ['42', 'kilometres on foot'] },
    { Quote: ['Something someone told us on the way.', 'Name and place'] },
  ],
};
