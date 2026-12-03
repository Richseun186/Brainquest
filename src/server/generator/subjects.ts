/**
 * Subject generators for the "always fresh" daily content.
 *
 * These cover the school-subject categories — Maths Fun, Quantitative Reasoning
 * and English (Synonyms, Antonyms, Figures of Speech, Fill in the Blank). Like
 * the rule-based generators in `templates.ts`, they produce brand-new,
 * provably-correct questions every day from a seeded RNG with no external
 * services. They all yield ordinary multiple-choice questions, so no client
 * rendering changes are needed.
 */
import { pickOne, randInt, shuffle, type Rng } from "./random";
import { buildChoices, numericChoices, type DraftQuestion } from "./templates";

/* -------------------------------------------------------------------------- */
/*  Maths Fun                                                                 */
/* -------------------------------------------------------------------------- */

const MATHS_OBJECTS = ["sweets", "oranges", "pencils", "exercise books", "mangoes", "biscuits"] as const;
const MATHS_NAMES = ["Ada", "Tunde", "Ngozi", "Emeka", "Fatima", "Musa", "Bola", "Chidi"] as const;

type MathsKind = "times" | "divide" | "fraction" | "percent" | "missing" | "age" | "money" | "average";

/**
 * Quick, playful arithmetic: times tables, exact division, fractions and
 * percentages of friendly numbers, missing-number puzzles and money problems.
 */
export function mathsFun(rng: Rng, difficulty: number): DraftQuestion {
  const easy = difficulty <= 2;
  const pool: MathsKind[] = easy
    ? ["times", "divide", "fraction", "missing", "money"]
    : ["times", "divide", "fraction", "percent", "money", "average", "missing", "age"];
  const kind = pickOne(rng, pool);

  if (kind === "times") {
    const a = randInt(rng, easy ? 2 : 6, easy ? 6 : 12);
    const b = randInt(rng, easy ? 2 : 7, easy ? 9 : 12);
    const answer = a * b;
    return {
      type: "maths_fun",
      difficulty,
      prompt: `What is ${a} × ${b}?`,
      hint: "Count in groups of the smaller number.",
      explanation: `${a} × ${b} = ${answer}.`,
      ...numericChoices(rng, answer, [answer + a, answer - b, a + b, answer + 1, answer - 1]),
    };
  }

  if (kind === "divide") {
    const b = randInt(rng, 2, easy ? 6 : 12);
    const answer = randInt(rng, 2, easy ? 9 : 12);
    const totalCount = b * answer;
    const object = pickOne(rng, MATHS_OBJECTS);
    return {
      type: "maths_fun",
      difficulty,
      prompt: `${totalCount} ${object} are shared equally among ${b} children. How many does each child get?`,
      hint: "Split the total into equal groups.",
      explanation: `${totalCount} ÷ ${b} = ${answer}, so each child gets ${answer}.`,
      ...numericChoices(rng, answer, [answer + 1, answer - 1, b, totalCount, answer + 2]),
    };
  }

  if (kind === "fraction") {
    const denom = pickOne(rng, [2, 4, 5]);
    const answer = randInt(rng, 2, easy ? 9 : 20);
    const totalCount = denom * answer;
    return {
      type: "maths_fun",
      difficulty,
      prompt: `What is ${denom === 2 ? "half" : `1/${denom}`} of ${totalCount}?`,
      hint: `Divide ${totalCount} into ${denom} equal parts.`,
      explanation: `${totalCount} ÷ ${denom} = ${answer}.`,
      ...numericChoices(rng, answer, [answer + 1, answer - 1, totalCount, totalCount / 2]),
    };
  }

  if (kind === "percent") {
    const pct = pickOne(rng, [10, 20, 25, 50]);
    const base = pickOne(rng, [20, 40, 60, 80, 100]);
    const answer = (base * pct) / 100;
    return {
      type: "maths_fun",
      difficulty,
      prompt: `What is ${pct}% of ${base}?`,
      hint: `${pct}% means ${pct} out of every 100.`,
      explanation: `${pct}% of ${base} = ${answer}.`,
      ...numericChoices(rng, answer, [answer + 5, answer - 5, base, base / 2]),
    };
  }

  if (kind === "missing") {
    const a = randInt(rng, 3, easy ? 9 : 12);
    const answer = randInt(rng, 3, easy ? 9 : 12);
    return {
      type: "maths_fun",
      difficulty,
      prompt: `Find the missing number: ${a} × ? = ${a * answer}.`,
      hint: "What must you multiply by to get that answer?",
      explanation: `${a} × ${answer} = ${a * answer}, so the missing number is ${answer}.`,
      ...numericChoices(rng, answer, [answer + 1, answer - 1, a, a * answer]),
    };
  }

  if (kind === "age") {
    const age = randInt(rng, 8, easy ? 14 : 16);
    const years = randInt(rng, 2, 7);
    const answer = age + years;
    const who = pickOne(rng, MATHS_NAMES);
    return {
      type: "maths_fun",
      difficulty,
      prompt: `${who} is ${age} years old. How old will ${who} be in ${years} years?`,
      hint: "Add the years to the current age.",
      explanation: `${age} + ${years} = ${answer}.`,
      ...numericChoices(rng, answer, [answer + 1, answer - 1, age - years, answer + 2]),
    };
  }

  if (kind === "average") {
    const base = randInt(rng, 4, 12);
    const nums = [base, base + 2, base + 4, base + 6];
    const answer = base + 3;
    return {
      type: "maths_fun",
      difficulty,
      prompt: `What is the average of ${nums.join(", ")}?`,
      hint: "Add them all, then divide by how many there are.",
      explanation: `Their sum is ${nums.reduce((s, n) => s + n, 0)}; dividing by 4 gives ${answer}.`,
      ...numericChoices(rng, answer, [answer + 1, answer - 1, base, base + 6]),
    };
  }

  // money — total cost or change.
  const price = randInt(rng, 5, easy ? 20 : 50);
  const qty = randInt(rng, 2, easy ? 5 : 9);
  const who = pickOne(rng, MATHS_NAMES);
  if (rng() < 0.5) {
    const answer = price * qty;
    return {
      type: "maths_fun",
      difficulty,
      prompt: `A pencil costs ₦${price}. How much do ${qty} pencils cost?`,
      hint: "Multiply the price by the number bought.",
      explanation: `₦${price} × ${qty} = ₦${answer}.`,
      ...numericChoices(rng, answer, [answer + price, answer - qty, price + qty, answer + 10]),
    };
  }
  const paid = price * qty + randInt(rng, 5, 40);
  const answer = paid - price * qty;
  return {
    type: "maths_fun",
    difficulty,
    prompt: `${who} buys ${qty} items at ₦${price} each and pays with ₦${paid}. How much change does ${who} get?`,
    hint: "Find the total cost, then subtract it from the money paid.",
    explanation: `Total cost is ₦${price * qty}; ₦${paid} − ₦${price * qty} = ₦${answer}.`,
    ...numericChoices(rng, answer, [answer + 5, answer - 5, price * qty, price + qty]),
  };
}

/* -------------------------------------------------------------------------- */
/*  Quantitative Reasoning                                                    */
/* -------------------------------------------------------------------------- */

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

type QuantKind = "series" | "letter_series" | "unit_rate" | "analogy" | "ratio" | "comparison" | "operation" | "distance";

/** Reasoning with numbers, letters, ratios and comparisons. */
export function quantitativeReasoning(rng: Rng, difficulty: number): DraftQuestion {
  const easy = difficulty <= 2;
  const pool: QuantKind[] = easy
    ? ["series", "letter_series", "unit_rate", "analogy"]
    : ["series", "letter_series", "unit_rate", "analogy", "ratio", "comparison", "operation", "distance"];
  const kind = pickOne(rng, pool);

  if (kind === "series") {
    const step = randInt(rng, 2, easy ? 5 : 9);
    const start = randInt(rng, 1, easy ? 5 : 12);
    const terms = [0, 1, 2, 3].map((i) => start + i * step);
    const answer = start + 4 * step;
    return {
      type: "quantitative_reasoning",
      difficulty,
      prompt: `Study the pattern and choose the next number: ${terms.join(", ")}, ?`,
      hint: `The numbers increase by ${step} each time.`,
      explanation: `Add ${step} each time: ${terms.join(", ")}, ${answer}.`,
      ...numericChoices(rng, answer, [answer + 1, answer - 1, answer + step, terms[3]]),
    };
  }

  if (kind === "letter_series") {
    const step = easy ? 1 : pickOne(rng, [1, 2]);
    const startIdx = randInt(rng, 0, 3);
    const seq = [0, 1, 2, 3].map((i) => LETTERS[startIdx + i * step]);
    const answerIdx = startIdx + 4 * step;
    const answer = LETTERS[answerIdx];
    const distractors = [LETTERS[answerIdx + 1], LETTERS[answerIdx - 1], LETTERS[answerIdx + step]].filter(
      (l): l is string => Boolean(l),
    );
    return {
      type: "quantitative_reasoning",
      difficulty,
      prompt: `Which letter comes next in this series? ${seq.join(", ")}, ?`,
      hint: `The letters skip ${step - 1} letter${step - 1 === 1 ? "" : "s"} each time.`,
      explanation: `Following the alphabet with a step of ${step}: ${seq.join(", ")}, ${answer}.`,
      ...buildChoices(rng, answer, distractors),
    };
  }

  if (kind === "unit_rate") {
    const each = randInt(rng, 3, easy ? 10 : 20);
    const n1 = randInt(rng, 2, 4);
    const n2 = n1 + randInt(rng, 1, 4);
    const total1 = each * n1;
    const answer = each * n2;
    const item = pickOne(rng, MATHS_OBJECTS);
    return {
      type: "quantitative_reasoning",
      difficulty,
      prompt: `If ${n1} ${item} cost ₦${total1}, how much do ${n2} ${item} cost?`,
      hint: "First find the cost of one, then multiply.",
      explanation: `One costs ₦${each}; ₦${each} × ${n2} = ₦${answer}.`,
      ...numericChoices(rng, answer, [answer + each, answer - each, total1, total1 + n2]),
    };
  }

  if (kind === "analogy") {
    const a = randInt(rng, 2, 9);
    const mult = pickOne(rng, [2, 3]);
    const b = a * mult;
    const c = randInt(rng, 2, 9);
    const answer = c * mult;
    return {
      type: "quantitative_reasoning",
      difficulty,
      prompt: `${a} is to ${b} as ${c} is to ?`,
      hint: `What was done to ${a} to get ${b}? Do the same to ${c}.`,
      explanation: `${a} × ${mult} = ${b}, so ${c} × ${mult} = ${answer}.`,
      ...numericChoices(rng, answer, [answer + mult, answer - mult, c + mult, answer + 1]),
    };
  }

  if (kind === "ratio") {
    const part = randInt(rng, 10, easy ? 30 : 60);
    const total = part * 3;
    return {
      type: "quantitative_reasoning",
      difficulty,
      prompt: `₦${total} is shared in the ratio 2 : 1. How much is the larger share?`,
      hint: "There are 3 parts in total — find the value of one part first.",
      explanation: `${total} ÷ 3 = ₦${part} per part; the larger share is 2 × ₦${part} = ₦${part * 2}.`,
      ...numericChoices(rng, part * 2, [part, total - part * 2, part * 2 + part, total]),
    };
  }

  if (kind === "comparison") {
    const pool = [
      { label: "1/2", value: 0.5 },
      { label: "2/3", value: 2 / 3 },
      { label: "40%", value: 0.4 },
      { label: "3/4", value: 0.75 },
      { label: "70%", value: 0.7 },
      { label: "1/5", value: 0.2 },
    ];
    // Keep four options with strictly distinct values so exactly one is largest.
    const values: number[] = [];
    const picked: typeof pool = [];
    for (const opt of shuffle(rng, pool)) {
      if (values.includes(opt.value)) continue;
      values.push(opt.value);
      picked.push(opt);
      if (picked.length === 4) break;
    }
    const largest = picked.reduce((best, o) => (o.value > best.value ? o : best), picked[0]);
    return {
      type: "quantitative_reasoning",
      difficulty,
      prompt: `Which of these is the largest?`,
      hint: "Change each one to a decimal or percentage to compare.",
      explanation: `${largest.label} is the largest value here.`,
      ...buildChoices(rng, largest.label, picked.map((o) => o.label)),
    };
  }

  if (kind === "operation") {
    const a = randInt(rng, 3, 9);
    const b = randInt(rng, 3, 9);
    const answer = a + b;
    const ops = [
      { sym: "+", label: "+ (add)" },
      { sym: "−", label: "− (subtract)" },
      { sym: "×", label: "× (multiply)" },
      { sym: "÷", label: "÷ (divide)" },
    ];
    const target = { sym: "+", label: "+ (add)" };
    return {
      type: "quantitative_reasoning",
      difficulty,
      prompt: `Which sign makes this true?  ${a} ___ ${b} = ${answer}`,
      hint: "Try each sign and see which one gives the number on the right.",
      explanation: `${a} + ${b} = ${answer}, so the sign is +.`,
      ...buildChoices(rng, target.label, ops.filter((o) => o.sym !== target.sym).map((o) => o.label)),
    };
  }

  // distance — simple multi-step rate.
  const km = randInt(rng, 2, easy ? 6 : 12);
  const days = randInt(rng, 3, 5);
  const answer = km * 2 * days;
  return {
    type: "quantitative_reasoning",
    difficulty,
    prompt: `A student walks ${km} km to school and ${km} km back home each day. How far does the student walk in ${days} days?`,
    hint: "Work out the distance for one day first, then multiply by the number of days.",
    explanation: `One day is ${km} + ${km} = ${km * 2} km; ${km * 2} × ${days} = ${answer} km.`,
    ...numericChoices(rng, answer, [answer + km, answer - km, km * days, km * 2]),
  };
}

/* -------------------------------------------------------------------------- */
/*  English — synonyms & antonyms                                             */
/* -------------------------------------------------------------------------- */

type WordEntry = { word: string; answer: string; distractors: [string, string, string]; hint: string };

const SYNONYM_BANK: WordEntry[] = [
  { word: "begin", answer: "start", distractors: ["end", "stop", "close"], hint: "The opposite of finish." },
  { word: "happy", answer: "glad", distractors: ["angry", "sad", "tired"], hint: "How you feel when things go well." },
  { word: "big", answer: "large", distractors: ["small", "thin", "short"], hint: "Think of size." },
  { word: "brave", answer: "courageous", distractors: ["afraid", "weak", "shy"], hint: "Not easily frightened." },
  { word: "quick", answer: "fast", distractors: ["slow", "late", "heavy"], hint: "Think of speed." },
  { word: "smart", answer: "clever", distractors: ["dull", "lazy", "rude"], hint: "Very good at thinking." },
  { word: "silent", answer: "quiet", distractors: ["loud", "noisy", "busy"], hint: "Hardly any sound." },
  { word: "wealthy", answer: "rich", distractors: ["poor", "hungry", "thin"], hint: "Having plenty of money." },
  { word: "difficult", answer: "hard", distractors: ["easy", "soft", "plain"], hint: "Not easy to do." },
  { word: "angry", answer: "furious", distractors: ["calm", "happy", "kind"], hint: "Very, very cross." },
  { word: "tired", answer: "weary", distractors: ["fresh", "awake", "strong"], hint: "Needing rest." },
  { word: "speak", answer: "talk", distractors: ["listen", "write", "read"], hint: "To say words aloud." },
  { word: "gift", answer: "present", distractors: ["price", "debt", "loss"], hint: "Something you give someone." },
  { word: "journey", answer: "trip", distractors: ["rest", "home", "map"], hint: "Travelling from one place to another." },
  { word: "famous", answer: "renowned", distractors: ["unknown", "hidden", "silent"], hint: "Known by many people." },
  { word: "ancient", answer: "old", distractors: ["new", "young", "fresh"], hint: "From long ago." },
  { word: "generous", answer: "kind", distractors: ["selfish", "greedy", "mean"], hint: "Happy to give and help." },
  { word: "delicious", answer: "tasty", distractors: ["bitter", "spoilt", "bland"], hint: "Tastes really good." },
  { word: "obey", answer: "comply", distractors: ["refuse", "ignore", "argue"], hint: "To do what you are told." },
  { word: "vacant", answer: "empty", distractors: ["full", "crowded", "busy"], hint: "Having nothing or no one inside." },
  { word: "rapid", answer: "swift", distractors: ["slow", "steady", "still"], hint: "Happening very quickly." },
  { word: "cheerful", answer: "joyful", distractors: ["gloomy", "angry", "tired"], hint: "Full of good spirits." },
];

const ANTONYM_BANK: WordEntry[] = [
  { word: "ancient", answer: "modern", distractors: ["old", "aged", "antique"], hint: "Belonging to today, not long ago." },
  { word: "generous", answer: "selfish", distractors: ["kind", "wealthy", "helpful"], hint: "Thinking only of yourself." },
  { word: "vacant", answer: "occupied", distractors: ["empty", "free", "open"], hint: "Already taken or in use." },
  { word: "brave", answer: "cowardly", distractors: ["bold", "strong", "proud"], hint: "Easily frightened." },
  { word: "expand", answer: "shrink", distractors: ["grow", "stretch", "widen"], hint: "To get smaller." },
  { word: "victory", answer: "defeat", distractors: ["win", "triumph", "success"], hint: "Losing instead of winning." },
  { word: "praise", answer: "criticise", distractors: ["admire", "applaud", "reward"], hint: "To point out faults." },
  { word: "enemy", answer: "friend", distractors: ["rival", "foe", "stranger"], hint: "Someone who is on your side." },
  { word: "rise", answer: "fall", distractors: ["climb", "soar", "ascend"], hint: "To go down." },
  { word: "scarce", answer: "plenty", distractors: ["rare", "limited", "few"], hint: "There is more than enough." },
  { word: "rude", answer: "polite", distractors: ["rough", "harsh", "noisy"], hint: "Showing good manners." },
  { word: "permanent", answer: "temporary", distractors: ["lasting", "steady", "fixed"], hint: "Lasting only a short while." },
  { word: "guilty", answer: "innocent", distractors: ["blamed", "charged", "sorry"], hint: "Not having done wrong." },
  { word: "poverty", answer: "wealth", distractors: ["hunger", "need", "lack"], hint: "Having a lot of money." },
  { word: "conceal", answer: "reveal", distractors: ["hide", "cover", "bury"], hint: "To show openly." },
  { word: "optimistic", answer: "pessimistic", distractors: ["hopeful", "positive", "cheerful"], hint: "Expecting the worst." },
  { word: "transparent", answer: "opaque", distractors: ["clear", "thin", "glassy"], hint: "You cannot see through it." },
  { word: "abundant", answer: "scanty", distractors: ["plenty", "ample", "rich"], hint: "Very little in amount." },
];

function wordChoice(rng: Rng, entry: WordEntry): { options: DraftQuestion["options"]; answer: string } {
  return buildChoices(rng, entry.answer, entry.distractors);
}

/** "Which word means the same as ___?" */
export function synonym(rng: Rng, difficulty: number): DraftQuestion {
  const entry = pickOne(rng, SYNONYM_BANK);
  return {
    type: "synonym",
    difficulty,
    prompt: `Which word means the same as "${entry.word}"?`,
    hint: entry.hint,
    explanation: `"${entry.answer}" is a synonym of "${entry.word}" — it means the same thing.`,
    ...wordChoice(rng, entry),
  };
}

/** "Which word is the opposite of ___?" */
export function antonym(rng: Rng, difficulty: number): DraftQuestion {
  const entry = pickOne(rng, ANTONYM_BANK);
  return {
    type: "antonym",
    difficulty,
    prompt: `Which word is the opposite of "${entry.word}"?`,
    hint: entry.hint,
    explanation: `"${entry.answer}" is an antonym of "${entry.word}" — it means the opposite.`,
    ...wordChoice(rng, entry),
  };
}

/* -------------------------------------------------------------------------- */
/*  English — figures of speech                                               */
/* -------------------------------------------------------------------------- */

const FIGURES = ["Simile", "Metaphor", "Personification", "Hyperbole", "Alliteration", "Onomatopoeia", "Idiom"] as const;

const FIGURE_BANK: Array<{ sentence: string; figure: (typeof FIGURES)[number]; hint: string; why: string }> = [
  { sentence: "The classroom was as quiet as a library.", figure: "Simile", hint: "It compares using the word 'as'.", why: "It compares two things using 'as'." },
  { sentence: "He runs like the wind.", figure: "Simile", hint: "It compares using the word 'like'.", why: "It compares using 'like'." },
  { sentence: "Her smile is a ray of sunshine.", figure: "Metaphor", hint: "It says one thing IS another.", why: "It calls her smile a ray of sunshine without using 'like' or 'as'." },
  { sentence: "Time is money.", figure: "Metaphor", hint: "It states one thing is another.", why: "It says time IS money — a direct comparison." },
  { sentence: "The wind whispered through the trees.", figure: "Personification", hint: "A thing does something human.", why: "The wind 'whispers' — a human action given to a thing." },
  { sentence: "The thunder grumbled in the distance.", figure: "Personification", hint: "A thing behaves like a person.", why: "Thunder 'grumble' like an annoyed person." },
  { sentence: "I've told you a million times!", figure: "Hyperbole", hint: "A wild exaggeration.", why: "It exaggerates for effect." },
  { sentence: "I'm so hungry I could eat a horse.", figure: "Hyperbole", hint: "An impossible exaggeration.", why: "It is a huge exaggeration about hunger." },
  { sentence: "Peter's playful puppy pounced.", figure: "Alliteration", hint: "The same sound repeats at the start.", why: "Several words begin with the 'p' sound." },
  { sentence: "She sells sea shells by the sea shore.", figure: "Alliteration", hint: "A repeated starting sound.", why: "The 's' sound repeats at the start of the words." },
  { sentence: "The bees buzzed and the door banged.", figure: "Onomatopoeia", hint: "Words that copy a sound.", why: "'Buzzed' and 'banged' sound like the noises they name." },
  { sentence: "The bacon sizzled in the pan.", figure: "Onomatopoeia", hint: "A word that imitates a sound.", why: "'Sizzled' imitates the sound of frying." },
  { sentence: "Break a leg at your performance!", figure: "Idiom", hint: "A phrase with a hidden meaning.", why: "It is a common saying meaning 'good luck'." },
  { sentence: "It's raining cats and dogs.", figure: "Idiom", hint: "A saying you cannot take literally.", why: "It is an idiom meaning it is raining heavily." },
];

/** "Which figure of speech is used in ___?" */
export function figureOfSpeech(rng: Rng, difficulty: number): DraftQuestion {
  const entry = pickOne(rng, FIGURE_BANK);
  const distractors = shuffle(rng, FIGURES.filter((f) => f !== entry.figure)).slice(0, 3);
  const figureName = entry.figure.toLowerCase();
  const article = /^[aeiou]/.test(figureName) ? "an" : "a";
  return {
    type: "figure_of_speech",
    difficulty,
    prompt: `Which figure of speech is used here? "${entry.sentence}"`,
    hint: entry.hint,
    explanation: `It is ${article} ${figureName}. ${entry.why}`,
    ...buildChoices(rng, entry.figure, [...distractors]),
  };
}

/* -------------------------------------------------------------------------- */
/*  English — fill in the blank                                               */
/* -------------------------------------------------------------------------- */

type ClozeEntry = { before: string; after: string; answer: string; distractors: [string, string, string]; hint: string; why: string };

const CLOZE_BANK: ClozeEntry[] = [
  { before: "She", after: "to school every morning.", answer: "walks", distractors: ["walk", "walking", "walked"], hint: "It happens every day, and 'she' is one person.", why: "'She' takes 'walks' (add -s for one person)." },
  { before: "I have", after: "my homework.", answer: "done", distractors: ["did", "do", "doing"], hint: "'Have' needs a past participle here.", why: "'Have done' is the correct present perfect form." },
  { before: "He is taller", after: "his brother.", answer: "than", distractors: ["then", "as", "that"], hint: "It compares two people.", why: "'Than' is used to compare." },
  { before: "There", after: "many students in the class.", answer: "are", distractors: ["is", "was", "am"], hint: "'Students' is plural and it is happening now.", why: "'There are' agrees with the plural 'students'." },
  { before: "She bought", after: "orange from the market.", answer: "an", distractors: ["a", "the", "some"], hint: "Listen to the first sound of the next word.", why: "'Orange' starts with a vowel sound, so we use 'an'." },
  { before: "We went to the market", after: "buy food.", answer: "to", distractors: ["for", "too", "two"], hint: "It shows the purpose of going.", why: "The infinitive 'to buy' shows purpose." },
  { before: "Neither John", after: "Mary came to the party.", answer: "nor", distractors: ["or", "and", "but"], hint: "It goes with 'neither'.", why: "'Neither… nor…' are used together." },
  { before: "The cat is sleeping", after: "the mat.", answer: "on", distractors: ["in", "at", "of"], hint: "Think about where the cat is resting.", why: "'On' is used for a surface." },
  { before: "He ran", after: "than everyone else.", answer: "faster", distractors: ["fast", "fastest", "fastly"], hint: "It compares his running with the others.", why: "The comparative 'faster' compares two things." },
  { before: "There are", after: "apples in the basket.", answer: "few", distractors: ["a little", "much", "a great deal of"], hint: "Apples can be counted one by one.", why: "'Few' is used with countable nouns." },
  { before: "If it", after: ", we will stay at home.", answer: "rains", distractors: ["will rain", "rained", "raining"], hint: "After 'if', we use the present tense for a real possibility.", why: "The first conditional uses the present simple after 'if'." },
  { before: "This is", after: "book I have ever read.", answer: "the best", distractors: ["better", "good", "best"], hint: "It compares with ALL the others.", why: "The superlative 'the best' compares it with everything else." },
  { before: "She has been living here", after: "2015.", answer: "since", distractors: ["for", "from", "by"], hint: "It is followed by a starting point in time.", why: "'Since' is used with a point in time." },
  { before: "The children", after: "playing in the field now.", answer: "are", distractors: ["is", "was", "has"], hint: "'Children' is plural and it is happening now.", why: "'Are' agrees with the plural subject." },
];

/** Choose the word that correctly completes the sentence. */
export function sentenceFill(rng: Rng, difficulty: number): DraftQuestion {
  const entry = pickOne(rng, CLOZE_BANK);
  return {
    type: "sentence_fill",
    difficulty,
    prompt: `Choose the word that correctly completes the sentence: "${entry.before} ___ ${entry.after}"`,
    hint: entry.hint,
    explanation: `${entry.why} The answer is "${entry.answer}".`,
    ...buildChoices(rng, entry.answer, entry.distractors),
  };
}
