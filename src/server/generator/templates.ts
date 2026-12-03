/**
 * Template generators for the "always fresh" daily content.
 *
 * These produce brand-new, provably-correct questions every day with **no
 * external services** — pure arithmetic/wordplay from a seeded RNG. They cover
 * the rule-based question types (patterns, logic & numbers, word scrambles).
 * Picture-based types are handled separately by the optional AI generator.
 */
import type { QuestionOption, QuestionType } from "@/lib/types";
import { clamp, pickOne, randInt, shuffle, type Rng } from "./random";

export type DraftQuestion = {
  type: QuestionType;
  difficulty: number;
  prompt: string;
  hint: string;
  options: QuestionOption[];
  /** The correct option id ("a".."d"). */
  answer: string;
  explanation: string;
};

/* -------------------------------------------------------------------------- */
/*  Option helpers                                                            */
/* -------------------------------------------------------------------------- */

const OPTION_IDS = ["a", "b", "c", "d"] as const;

/** Shuffle a correct label together with its distractors and assign option ids. */
export function buildChoices(
  rng: Rng,
  correct: string,
  distractors: string[],
): { options: QuestionOption[]; answer: string } {
  const unique: string[] = [];
  for (const d of distractors) {
    if (d !== correct && !unique.includes(d)) unique.push(d);
  }
  const labels = shuffle(rng, [correct, ...unique.slice(0, 3)]);
  const options = labels.map((label, i) => ({ id: OPTION_IDS[i], label }));
  const answer = options.find((o) => o.label === correct)!.id;
  return { options, answer };
}

/** Build numeric choices, guaranteeing three distinct positive distractors. */
export function numericChoices(
  rng: Rng,
  answer: number,
  candidates: number[],
): { options: QuestionOption[]; answer: string } {
  const seen = new Set<number>([answer]);
  const chosen: number[] = [];
  for (const c of shuffle(rng, candidates)) {
    if (c > 0 && !seen.has(c)) {
      seen.add(c);
      chosen.push(c);
      if (chosen.length === 3) break;
    }
  }
  let delta = 1;
  while (chosen.length < 3) {
    const c = answer + delta;
    if (c > 0 && !seen.has(c)) {
      seen.add(c);
      chosen.push(c);
    }
    delta++;
  }
  return buildChoices(rng, String(answer), chosen.map(String));
}

/* -------------------------------------------------------------------------- */
/*  Pattern / sequence puzzles                                                */
/* -------------------------------------------------------------------------- */

export function patternSequence(rng: Rng, difficulty: number): DraftQuestion {
  const easy = difficulty <= 2;
  const style = easy
    ? pickOne(rng, ["arithmetic", "arithmetic", "squares"] as const)
    : pickOne(rng, ["arithmetic", "geometric", "squares", "increasing"] as const);

  let terms: number[];
  let next: number;
  let hint: string;
  let rule: string;

  if (style === "geometric") {
    const start = randInt(rng, 1, 4);
    const ratio = pickOne(rng, [2, 3]);
    terms = [0, 1, 2, 3].map((i) => start * ratio ** i);
    next = start * ratio ** 4;
    hint = `Each number is multiplied by ${ratio}.`;
    rule = `It multiplies by ${ratio} each time`;
  } else if (style === "squares") {
    const start = easy ? 1 : randInt(rng, 2, 5);
    terms = [0, 1, 2, 3].map((i) => (start + i) ** 2);
    next = (start + 4) ** 2;
    hint = "These are square numbers.";
    rule = "Each term is a square number";
  } else if (style === "increasing") {
    const start = randInt(rng, 1, 6);
    terms = [start];
    for (let step = 1; step <= 3; step++) terms.push(terms[terms.length - 1] + step);
    next = terms[terms.length - 1] + 4;
    hint = "The gap grows by one each time.";
    rule = "The amount added grows by 1 each time";
  } else {
    const start = easy ? randInt(rng, 1, 9) : randInt(rng, 5, 40);
    const step = easy ? randInt(rng, 2, 6) : randInt(rng, 4, 12);
    terms = [0, 1, 2, 3].map((i) => start + i * step);
    next = start + 4 * step;
    hint = `The numbers grow by ${step} each time.`;
    rule = `It adds ${step} each time`;
  }

  const distractors = [
    next - 1,
    next + 1,
    next - 2,
    next + 2,
    next * 2,
    terms[3],
    next + (terms[3] - terms[2]),
    next - (terms[1] - terms[0]),
  ];

  return {
    type: "pattern_sequence",
    difficulty,
    prompt: `Look at the pattern: ${terms.join(", ")}, ? What number comes next?`,
    hint,
    explanation: `${rule}: ${terms.join(", ")}, ${next}.`,
    ...numericChoices(rng, next, distractors),
  };
}

/* -------------------------------------------------------------------------- */
/*  Logic & number problems                                                   */
/* -------------------------------------------------------------------------- */

const NAMES = [
  { name: "Chinedu", p: "he" },
  { name: "Amaka", p: "she" },
  { name: "Tunde", p: "he" },
  { name: "Ngozi", p: "she" },
  { name: "Emeka", p: "he" },
  { name: "Fatima", p: "she" },
  { name: "Musa", p: "he" },
  { name: "Aisha", p: "she" },
  { name: "Bola", p: "she" },
  { name: "Ifeoma", p: "she" },
  { name: "Kelechi", p: "he" },
  { name: "Chioma", p: "she" },
  { name: "Sani", p: "he" },
  { name: "Zainab", p: "she" },
  { name: "Yemi", p: "he" },
  { name: "Uche", p: "he" },
] as const;

const OBJECTS = ["oranges", "mangoes", "pencils", "exercise books", "sweets", "groundnuts", "sachets of water", "loaves of bread"] as const;

const POSSESSIVE: Record<string, string> = { he: "his", she: "her" };
const SUBJECT: Record<string, string> = { he: "he", she: "she" };

export function logicNumber(rng: Rng, difficulty: number): DraftQuestion {
  const easy = difficulty <= 2;
  const who = pickOne(rng, NAMES);
  const subject = SUBJECT[who.p];

  type Sub = "spend" | "total" | "share" | "multiply" | "difference";
  const pool: Sub[] = easy
    ? ["spend", "total", "total"]
    : difficulty <= 3
      ? ["spend", "total", "share", "multiply"]
      : ["multiply", "share", "difference", "total"];
  const sub = pickOne(rng, pool);

  if (sub === "share") {
    const each = randInt(rng, easy ? 2 : 3, easy ? 5 : 9);
    const friends = randInt(rng, 2, easy ? 4 : 6);
    const totalCount = each * friends;
    const object = pickOne(rng, OBJECTS);
    return {
      type: "logic_number",
      difficulty,
      prompt: `${who.name} shares ${totalCount} ${object} equally among ${friends} friends. How many does each friend get?`,
      hint: "Split the total into equal groups.",
      explanation: `${totalCount} ÷ ${friends} = ${each}, so each friend gets ${each}.`,
      ...numericChoices(rng, each, [each + 1, each - 1, friends, totalCount, each + 2]),
    };
  }

  if (sub === "multiply") {
    const packs = randInt(rng, 2, easy ? 5 : 9);
    const perPack = randInt(rng, 2, easy ? 6 : 12);
    const totalCount = packs * perPack;
    const object = pickOne(rng, OBJECTS);
    return {
      type: "logic_number",
      difficulty,
      prompt: `${who.name} buys ${packs} packs of ${object}. Each pack holds ${perPack}. How many ${object} is that in total?`,
      hint: "Multiply the packs by what each one holds.",
      explanation: `${packs} × ${perPack} = ${totalCount}.`,
      ...numericChoices(rng, totalCount, [totalCount + perPack, totalCount - packs, packs + perPack, totalCount + 1, totalCount - 1]),
    };
  }

  if (sub === "difference") {
    const a = randInt(rng, 10, 60);
    const b = a + randInt(rng, 5, 40);
    const answer = b - a;
    const object = pickOne(rng, OBJECTS);
    return {
      type: "logic_number",
      difficulty,
      prompt: `A trader sold ${a} ${object} on Monday and ${b} on Tuesday. How many more were sold on Tuesday?`,
      hint: "Subtract the smaller number from the bigger one.",
      explanation: `${b} − ${a} = ${answer} more on Tuesday.`,
      ...numericChoices(rng, answer, [answer + 1, answer - 1, a + b, b, answer + 5]),
    };
  }

  // spend / total — money problems.
  const a = easy ? randInt(rng, 5, 50) : randInt(rng, 50, 500);
  const b = easy ? randInt(rng, 2, a - 1) : randInt(rng, 20, a - 10);
  if (sub === "spend") {
    const answer = a - b;
    return {
      type: "logic_number",
      difficulty,
      prompt: `${who.name} has ₦${a}. ${capitalize(subject)} buys something for ₦${b}. How much is left?`,
      hint: "Take away what was spent.",
      explanation: `₦${a} − ₦${b} = ₦${answer}.`,
      ...numericChoices(rng, answer, [answer + 10, answer - 10, a + b, b, answer + 1]),
    };
  }
  const answer = a + b;
  return {
    type: "logic_number",
    difficulty,
    prompt: `${who.name} has ₦${a} and is given ₦${b}. How much does ${who.name} have now?`,
    hint: "Put the two amounts together.",
    explanation: `₦${a} + ₦${b} = ₦${answer}.`,
    ...numericChoices(rng, answer, [answer - 10, answer + 10, a - b, b, answer + 1]),
  };
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/* -------------------------------------------------------------------------- */
/*  Word scrambles                                                            */
/* -------------------------------------------------------------------------- */

const SCRAMBLE_BANK: Array<{ word: string; category: string; hint: string }> = [
  { word: "MANGO", category: "fruit", hint: "A sweet orange-yellow tropical fruit." },
  { word: "PAPAYA", category: "fruit", hint: "A large fruit, green outside with orange flesh." },
  { word: "BANANA", category: "fruit", hint: "A long yellow fruit that grows in bunches." },
  { word: "ORANGE", category: "fruit", hint: "A round citrus fruit full of juice." },
  { word: "PINEAPPLE", category: "fruit", hint: "A spiky fruit with a crown of leaves." },
  { word: "GUAVA", category: "fruit", hint: "A small green fruit with pink flesh." },
  { word: "PAWPAW", category: "fruit", hint: "Another name for papaya." },
  { word: "COCONUT", category: "fruit", hint: "A hard fruit with water inside." },
  { word: "ELEPHANT", category: "animal", hint: "The largest land animal, with a trunk." },
  { word: "GIRAFFE", category: "animal", hint: "The tallest animal, with a long neck." },
  { word: "MONKEY", category: "animal", hint: "A clever animal that loves bananas." },
  { word: "ANTELOPE", category: "animal", hint: "A fast African animal that leaps." },
  { word: "LEOPARD", category: "animal", hint: "A big spotted cat that climbs trees." },
  { word: "TORTOISE", category: "animal", hint: "A slow reptile with a hard shell." },
  { word: "CROCODILE", category: "animal", hint: "A reptile with a long snout in rivers." },
  { word: "BUTTERFLY", category: "animal", hint: "An insect with colourful wings." },
  { word: "PENCIL", category: "school item", hint: "You write with it and can rub it out." },
  { word: "ERASER", category: "school item", hint: "It removes pencil marks." },
  { word: "TEACHER", category: "school item", hint: "The person who leads the class." },
  { word: "LIBRARY", category: "place", hint: "A quiet place full of books." },
  { word: "HOSPITAL", category: "place", hint: "Where nurses and doctors work." },
  { word: "MARKET", category: "place", hint: "A busy place where people buy and sell." },
  { word: "STADIUM", category: "place", hint: "A big arena for matches." },
  { word: "AIRPORT", category: "place", hint: "Where aeroplanes take off and land." },
  { word: "RIVER", category: "nature", hint: "Flowing water that runs to the sea." },
  { word: "VOLCANO", category: "nature", hint: "A mountain that can erupt." },
  { word: "DESERT", category: "nature", hint: "A very dry, sandy region." },
  { word: "RAINBOW", category: "nature", hint: "Colours seen after the rain." },
  { word: "MOUNTAIN", category: "nature", hint: "A very high, rocky landform." },
  { word: "GRAVITY", category: "science", hint: "The force that pulls things down." },
  { word: "ENERGY", category: "science", hint: "What makes things work or move." },
  { word: "OXYGEN", category: "science", hint: "The gas we breathe to stay alive." },
  { word: "MAGNET", category: "science", hint: "It attracts iron and steel." },
  { word: "PLANET", category: "science", hint: "A world that orbits a star." },
  { word: "CLIMATE", category: "science", hint: "The usual weather of a place over time." },
  { word: "NUMBER", category: "maths", hint: "You count with these." },
  { word: "CIRCLE", category: "maths", hint: "A perfectly round shape." },
  { word: "TRIANGLE", category: "maths", hint: "A shape with three sides." },
  { word: "FRACTION", category: "maths", hint: "A part of a whole, like a half." },
  { word: "SQUARE", category: "maths", hint: "A shape with four equal sides." },
  { word: "GOVERNMENT", category: "civics", hint: "The people who run a country." },
  { word: "FREEDOM", category: "civics", hint: "Being free to make your own choices." },
  { word: "CITIZEN", category: "civics", hint: "A legal member of a country." },
  { word: "ECLIPSE", category: "science", hint: "When one heavenly body hides another." },
  { word: "MUSIC", category: "arts", hint: "Sounds arranged to be pleasant, like a song." },
  { word: "DANCE", category: "arts", hint: "Moving your body to a rhythm." },
  { word: "PAINTING", category: "arts", hint: "A picture made with colours." },
  { word: "POETRY", category: "arts", hint: "Writing with rhythm and feeling." },
];

function scrambleWord(rng: Rng, word: string): string {
  let shuffled = word;
  for (let i = 0; i < 8 && shuffled === word; i++) {
    shuffled = shuffle(rng, word.split("")).join("");
  }
  return shuffled === word && word.length > 2 ? [...word].reverse().join("") : shuffled;
}

export function wordScramble(rng: Rng, difficulty: number): DraftQuestion {
  // Easier levels get shorter words, harder levels longer ones.
  const maxLen = clamp(4 + difficulty, 6, 11);
  const minLen = difficulty <= 2 ? 4 : 6;
  const eligible = SCRAMBLE_BANK.filter(
    (entry) => entry.word.length >= minLen && entry.word.length <= maxLen,
  );
  const entry = pickOne(rng, eligible.length > 0 ? eligible : SCRAMBLE_BANK);
  const scrambled = scrambleWord(rng, entry.word);

  const distractors = shuffle(
    rng,
    SCRAMBLE_BANK.filter((e) => e.word !== entry.word && e.word !== scrambled).map((e) => e.word),
  ).slice(0, 3);

  return {
    type: "word_scramble",
    difficulty,
    prompt: `Unscramble the letters to find a ${entry.category} word: "${scrambled}".`,
    hint: entry.hint,
    explanation: `"${scrambled}" unscrambles to "${entry.word}".`,
    ...buildChoices(rng, entry.word, distractors),
  };
}
