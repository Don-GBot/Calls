// Trash talk lines — {coin} and {side} get replaced
const UP_WINS = [
  "📈 {coin} bulls eating GOOD tonight",
  "Bears in absolute shambles rn",
  "{coin} said UP and meant it",
  "If you picked DOWN you owe everyone an apology",
  "The bears tried. They failed.",
  "📈 Another day, another bear funeral",
  "{coin} went UP? Shocking. Said no one.",
  "DOWN pickers currently googling 'how to cope'",
  "Bulls: 1, Bears: crying in the shower",
  "Imagine picking DOWN on {coin} lmaooo",
  "{coin} pumped and it wasn't even close",
  "Bears really thought they had this one 💀",
  "UP gang stays winning",
  "The DOWN side of this trade was being wrong",
  "{coin} said 'nah I'm good' to the bears",
];

const DOWN_WINS = [
  "📉 {coin} bears feasting tonight",
  "Bulls absolutely REKT",
  "{coin} said DOWN and didn't stutter",
  "UP pickers in the mud rn",
  "Gravity always wins eventually",
  "📉 Another day, another bull trap",
  "{coin} dropped harder than my portfolio",
  "UP pickers currently deleting the app",
  "Bears: 1, Bulls: questioning life choices",
  "Imagine being bullish on {coin} lmaooo",
  "{coin} dumped and it wasn't even close",
  "Bulls really said 'this time is different' 💀",
  "DOWN gang called it",
  "The only thing going UP is the copium",
  "{coin} chose violence today",
];

const TIE_LINES = [
  "🤝 {coin} said 'I'm not moving and you can't make me'",
  "Flatline. {coin} is literally asleep.",
  "Nobody wins because {coin} is boring rn",
  "The most exciting 60 seconds of nothing",
  "{coin} really just sat there. Incredible.",
  "Stablecoin behavior from {coin}",
];

export function getTrashTalk(coin: string, winningSide: "up" | "down" | "tie"): string {
  const lines = winningSide === "up" ? UP_WINS : winningSide === "down" ? DOWN_WINS : TIE_LINES;
  const line = lines[Math.floor(Math.random() * lines.length)];
  return line.replace(/\{coin\}/g, coin);
}
