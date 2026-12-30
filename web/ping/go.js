// Straight on to the game. The part after "#" (a friend's round) never reaches a server, so it is carried over here.
// replace() leaves this page out of the history, so Back goes to where the visitor came from.
location.replace('../' + (location.hash.startsWith('#ping=') ? location.hash : '#ping'));
