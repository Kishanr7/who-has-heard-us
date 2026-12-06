// Gentle starting words for a message to a star, by occasion. Plain text the person can change; nothing here is sent anywhere.
export const OCCASIONS = [
  { id: 'hello', label: 'Just hello', lines: ['Hello from Earth.', 'We are here, and we are looking up.', 'Hello, neighbour.'] },
  { id: 'birthday', label: 'Birthday', lines: ['Happy birthday. I hope this year is gentle and bright.', 'Another year around the Sun. Happy birthday.', 'Today this star is lit for you.'] },
  { id: 'anniversary', label: 'Anniversary', lines: ['Still choosing you, every year.', 'Another year together. Thank you for all of them.', 'Of all the stars, I would still pick you.'] },
  { id: 'memory', label: 'In memory', lines: ['Still thinking of you. Shine on.', 'I look up and remember you.', 'Your light is still reaching me.'] },
  { id: 'baby', label: 'New baby', lines: ['Welcome to the world, little one.', 'The whole sky was waiting for you.', 'You are loved, small star.'] },
  { id: 'thanks', label: 'Thank you', lines: ['Thank you for everything you have been to me.', 'You made my sky bigger. Thank you.', 'Grateful for you, always.'] },
  { id: 'missing', label: 'Missing you', lines: ['Missing you from here. I hope you can see this star too.', 'Same sky, different places. Thinking of you.', 'Look up tonight. I will be looking too.'] },
];
export const MAX_MESSAGE = 140;
// The same, for a message tied to a particular date (a day-card star): {d} is replaced with the date. Gentle, short, and written to be changed.
export const DATED = [
  { id: 'birthday', label: 'Birthday', lines: ['{d}: the day the world got you. Happy birthday.', 'Since {d}, the sky has been a little brighter. Happy birthday.', 'Happy birthday. I have been glad of {d} every year since.'] },
  { id: 'anniversary', label: 'Anniversary', lines: ['{d}: still the best day. Happy anniversary.', 'Since {d}, you are my favourite star.', 'I would choose {d} all over again.'] },
  { id: 'memory', label: 'In memory', lines: ['{d}. I still look up and think of you.', 'Gone from {d}, never from the sky. Shine on.', 'Since {d}, this star is yours.'] },
  { id: 'baby', label: 'New baby', lines: ['{d}: you arrived, and the sky made room.', 'Born {d}. Welcome, little star.', 'Since {d}, you are the brightest thing we know.'] },
  { id: 'other', label: 'Something else', lines: ['{d} mattered. I am still looking up.', 'On {d}, something changed. Thank you.', 'Remembering {d}, from under the same sky.'] },
];
export const datedOccasions = (d) => DATED.map((o) => ({ ...o, lines: o.lines.map((l) => l.replace('{d}', d)) }));
