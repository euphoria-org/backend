/*
  Question banks for all four Euphoria tests. Original wording written for Euphoria.
  Used by scripts/seed.js. Interleaved so consecutive questions come from different areas.
*/

/* ------------------------------- MBTI -------------------------------
   Answer 1–5. "+" agreeing scores positiveLetter; "-" agreeing scores negativeLetter.
   10 per dimension, 5 each way. */
const MBTI_DIMS = {
  EI: { dimensionName: "Extraversion-Introversion", positiveLetter: "E", negativeLetter: "I" },
  SN: { dimensionName: "Sensing-Intuition", positiveLetter: "S", negativeLetter: "N" },
  TF: { dimensionName: "Thinking-Feeling", positiveLetter: "T", negativeLetter: "F" },
  JP: { dimensionName: "Judging-Perceiving", positiveLetter: "J", negativeLetter: "P" },
};

const MBTI_ITEMS = {
  EI: [
    ["+", "I feel energised after spending time with a group of people."],
    ["-", "After a social event, I need quiet time alone to recharge."],
    ["+", "I usually start conversations with people I don't know."],
    ["-", "I'd rather have a deep talk with one person than mingle in a crowd."],
    ["+", "I think best when I talk ideas through out loud."],
    ["-", "I like to think things through on my own before I share them."],
    ["+", "I enjoy being at the centre of things at social events."],
    ["-", "I find long periods of socialising tiring."],
    ["+", "I prefer working in a busy, lively space."],
    ["-", "I prefer to spend my free evenings at home."],
  ],
  SN: [
    ["+", "I trust facts and direct experience more than theories."],
    ["-", "I often think about future possibilities and what could be."],
    ["+", "I notice small practical details that others miss."],
    ["-", "I enjoy exploring abstract ideas and theories."],
    ["+", "I prefer clear, step-by-step instructions."],
    ["-", "I look for patterns and hidden meanings in things."],
    ["+", "I focus on what is happening now rather than what might happen."],
    ["-", "I get bored with routine and like to try new approaches."],
    ["+", "I like ideas that have a clear practical use."],
    ["-", "I often trust my hunches, even without evidence."],
  ],
  TF: [
    ["+", "I make decisions based on logic rather than feelings."],
    ["-", "I think about how my decisions will affect people's feelings."],
    ["+", "I value honesty even when it might upset someone."],
    ["-", "I find it hard to give criticism, even when it's needed."],
    ["+", "I can stay objective when a friend is upset."],
    ["-", "I am easily moved by other people's stories and struggles."],
    ["+", "In a disagreement, I focus on the facts more than on how people feel."],
    ["-", "Harmony in a group matters a lot to me."],
    ["+", "I enjoy analysing problems to find the most efficient solution."],
    ["-", "I rely on my personal values when making important choices."],
  ],
  JP: [
    ["+", "I like to have a clear plan before I start something."],
    ["-", "I prefer to keep my options open rather than commit early."],
    ["+", "I finish tasks well before the deadline."],
    ["-", "I often do my best work close to a deadline."],
    ["+", "I keep my space and schedule organised."],
    ["-", "I like to go with the flow rather than follow a schedule."],
    ["+", "I feel uneasy when plans change at the last minute."],
    ["-", "I enjoy starting new projects more than finishing them."],
    ["+", "I like making decisions quickly and moving on."],
    ["-", "I'm comfortable leaving some things undecided."],
  ],
};

const interleave = (groups) => {
  const keys = Object.keys(groups);
  const max = Math.max(...keys.map((k) => groups[k].length));
  const out = [];
  for (let i = 0; i < max; i++) for (const k of keys) if (groups[k][i]) out.push([k, groups[k][i]]);
  return out;
};

const mbti = interleave(MBTI_ITEMS).map(([dim, [scoreDirection, question]], i) => ({
  question,
  scoreDirection,
  ...MBTI_DIMS[dim],
  order: i + 1,
}));

/* ------------------------------- PERMA ------------------------------
   Answer 0–10. "-" items are reverse-scored (10 − answer). 4 per pillar. */
const PERMA_NAMES = { P: "Positive Emotion", E: "Engagement", R: "Relationships", M: "Meaning", A: "Accomplishment" };
const PERMA_ITEMS = {
  P: [
    ["+", "How often do you feel cheerful during a typical week?"],
    ["+", "How often do you feel calm and content?"],
    ["-", "How often do you feel worried or on edge?"],
    ["+", "How often do you look forward to the day ahead?"],
  ],
  E: [
    ["+", "How often do you become so absorbed in an activity that you lose track of time?"],
    ["+", "How interested and excited do you feel about the things you do?"],
    ["-", "How often do you feel bored or disconnected from what you're doing?"],
    ["+", "How often do you get to use your strengths in your daily life?"],
  ],
  R: [
    ["+", "How supported do you feel by the people around you?"],
    ["+", "How satisfied are you with your close relationships?"],
    ["-", "How often do you feel lonely, even when other people are around?"],
    ["+", "How often do you feel cared for and appreciated?"],
  ],
  M: [
    ["+", "How much do you feel your life has a sense of purpose?"],
    ["+", "How much do you feel that what you do each day is worthwhile?"],
    ["-", "How often do you feel your life lacks direction?"],
    ["+", "How connected do you feel to something bigger than yourself?"],
  ],
  A: [
    ["+", "How often do you make progress towards goals that matter to you?"],
    ["+", "How often do you finish what you set out to do?"],
    ["-", "How often do you feel you are falling behind?"],
    ["+", "How capable do you feel of handling your responsibilities?"],
  ],
};
const perma = interleave(PERMA_ITEMS).map(([dimension, [scoreDirection, question]], i) => ({
  question,
  dimension,
  dimensionName: PERMA_NAMES[dimension],
  scoreDirection,
  order: i + 1,
}));

/* -------------------------------- IQ --------------------------------
   Multiple choice; correctAnswer is the 0-based option index. 6 per area, easy → hard. */
const IQ_ITEMS = {
  "Logical Reasoning": [
    ["Easy", "All squares are rectangles, and all rectangles have four sides. Which statement must be true?",
      ["All four-sided shapes are squares", "All squares have four sides", "Some rectangles do not have four sides", "No rectangles are squares"], 1,
      "Squares are rectangles, and every rectangle has four sides, so every square has four sides."],
    ["Easy", "Ravi is taller than Meera. Meera is taller than Arjun. Who is the shortest?",
      ["Ravi", "Meera", "Arjun", "It cannot be worked out"], 2,
      "Ravi > Meera > Arjun, so Arjun is the shortest."],
    ["Medium", "If it rains, the match is cancelled. The match was not cancelled. What follows?",
      ["It rained", "It did not rain", "The match was played indoors", "Nothing can be concluded"], 1,
      "If rain always cancels the match, and the match wasn't cancelled, it cannot have rained."],
    ["Medium", "Five friends sit in a row of five seats. Asha sits in the middle seat. Ben sits immediately to Asha's left. Chen sits in the far-right seat. Dev does not sit next to Chen. Counting from the left, which seat does Esha take?",
      ["Seat 1", "Seat 2", "Seat 4", "Seat 5"], 2,
      "Asha is seat 3, Ben seat 2, Chen seat 5. Dev can't be seat 4 (next to Chen), so Dev is seat 1 and Esha is seat 4."],
    ["Hard", "No artists are accountants. Some accountants are musicians. Which statement must be true?",
      ["Some musicians are not artists", "No musicians are artists", "Some artists are musicians", "All musicians are accountants"], 0,
      "The musicians who are accountants cannot be artists, so at least some musicians are not artists."],
    ["Hard", "A says: \"B is lying.\" B says: \"C is lying.\" C says: \"A and B are both lying.\" Who is telling the truth?",
      ["A only", "B only", "C only", "A and C"], 1,
      "If A were truthful, C would be truthful too, but C says A is lying, a contradiction. So A lies, B tells the truth and C lies, which is consistent."],
  ],
  "Pattern Recognition": [
    ["Easy", "What comes next? 3, 6, 9, 12, …", ["14", "15", "16", "18"], 1, "Each number goes up by 3."],
    ["Easy", "What comes next? A, C, E, G, …", ["H", "I", "J", "K"], 1, "Every other letter of the alphabet: skip one each time."],
    ["Medium", "What comes next? 2, 6, 12, 20, 30, …", ["36", "40", "42", "44"], 2, "The gaps grow by 2 each time (4, 6, 8, 10, 12), so 30 + 12 = 42."],
    ["Medium", "What comes next? 1, 4, 9, 16, 25, …", ["30", "35", "36", "49"], 2, "These are square numbers: 1², 2², 3², 4², 5², then 6² = 36."],
    ["Hard", "What comes next? 2, 3, 5, 9, 17, …", ["25", "31", "33", "34"], 2, "The gaps double each time (1, 2, 4, 8, 16), so 17 + 16 = 33."],
    ["Hard", "What comes next? Z, X, U, Q, …", ["M", "L", "K", "N"], 1, "Moving back through the alphabet by 2, 3, 4, then 5 letters: Q minus 5 letters is L."],
  ],
  "Verbal Comprehension": [
    ["Easy", "Which word is closest in meaning to \"rapid\"?", ["Slow", "Quick", "Calm", "Late"], 1, "Rapid means fast or quick."],
    ["Easy", "Bird is to nest as bee is to …", ["Honey", "Flower", "Hive", "Sting"], 2, "A nest is a bird's home; a hive is a bee's home."],
    ["Medium", "Which word does not belong with the others?", ["Apple", "Banana", "Carrot", "Mango"], 2, "A carrot is a vegetable; the others are fruits."],
    ["Medium", "Which word is most nearly opposite in meaning to \"scarce\"?", ["Rare", "Plentiful", "Small", "Hidden"], 1, "Scarce means in short supply; plentiful means there is a lot of it."],
    ["Hard", "Doctor is to patient as teacher is to …", ["School", "Student", "Lesson", "Book"], 1, "A doctor serves a patient; a teacher serves a student."],
    ["Hard", "Choose the word that best completes the sentence: \"Her argument was so ___ that even her critics agreed with it.\"",
      ["Ambiguous", "Persuasive", "Lengthy", "Hesitant"], 1, "Only a persuasive argument would win over critics."],
  ],
  "Numerical Ability": [
    ["Easy", "What is 15% of 200?", ["15", "30", "25", "35"], 1, "10% of 200 is 20 and 5% is 10, so 15% is 30."],
    ["Easy", "A book costs ₹240 and a pen costs ₹60. How much do 2 books and 3 pens cost in total?", ["₹600", "₹640", "₹660", "₹720"], 2, "2 × 240 = 480 and 3 × 60 = 180; 480 + 180 = 660."],
    ["Medium", "A train travels 180 km in 3 hours. At the same speed, how far does it travel in 5 hours?", ["240 km", "280 km", "300 km", "320 km"], 2, "Its speed is 60 km per hour, so 5 hours covers 300 km."],
    ["Medium", "The average of 4, 8, 10 and x is 9. What is x?", ["12", "13", "14", "16"], 2, "Four numbers averaging 9 add up to 36. 4 + 8 + 10 = 22, so x = 14."],
    ["Hard", "A price goes up by 20% and then comes down by 20%. Compared with the original price, the final price is …",
      ["The same", "4% lower", "4% higher", "2% lower"], 1, "1.2 × 0.8 = 0.96, so the final price is 4% below the original."],
    ["Hard", "Three workers finish a job in 8 days. Working at the same rate, how long would 4 workers take?", ["5 days", "6 days", "7 days", "10 days"], 1, "The job takes 3 × 8 = 24 worker-days, and 24 ÷ 4 = 6 days."],
  ],
  "Spatial Reasoning": [
    ["Easy", "How many faces does a cube have?", ["4", "6", "8", "12"], 1, "A cube has six square faces."],
    ["Easy", "You are facing north and turn 90° clockwise. Which direction are you facing now?", ["South", "West", "East", "North"], 2, "Turning clockwise from north brings you to east."],
    ["Medium", "A large cube is painted on every side and then cut into 27 equal smaller cubes. How many small cubes have paint on exactly two faces?",
      ["8", "12", "6", "4"], 1, "Two-face cubes sit on the edges, excluding corners: 12 edges × 1 cube each = 12."],
    ["Medium", "You are facing east. You turn 180°, then turn 90° anticlockwise. Which direction are you facing?", ["North", "South", "East", "West"], 1, "A 180° turn from east faces west; 90° anticlockwise from west faces south."],
    ["Hard", "On a standard die, opposite faces add up to 7. If 2 is on top and 3 faces you, which number is on the face away from you?",
      ["4", "5", "6", "1"], 0, "The face opposite 3 is 7 − 3 = 4."],
    ["Hard", "A large cube is painted on every side and then cut into 27 equal smaller cubes. How many small cubes have no paint at all?",
      ["0", "1", "3", "6"], 1, "Only the single cube in the very centre is hidden from every face."],
  ],
};

// Order: by difficulty band, rotating through areas so each page mixes areas.
const iqFlat = [];
for (const band of ["Easy", "Medium", "Hard"]) {
  const perArea = Object.fromEntries(Object.entries(IQ_ITEMS).map(([cat, items]) => [cat, items.filter((x) => x[0] === band)]));
  for (const [cat, [difficulty, question, options, correctAnswer, explanation]] of interleave(perArea)) {
    iqFlat.push({ category: cat, difficulty, question, options, correctAnswer, explanation });
  }
}
const iq = iqFlat.map((q, i) => ({ ...q, points: q.difficulty === "Hard" ? 2 : 1, order: i + 1 }));

/* -------------------------------- EQ --------------------------------
   Answer 1–5. "-" items are reverse-scored (6 − answer). 6 per area. */
const EQ_NAMES = { SA: "Self-awareness", SM: "Self-management", SO: "Social awareness", RM: "Relationship management" };
const EQ_ITEMS = {
  SA: [
    ["+", "I can usually name the emotion I'm feeling as it happens."],
    ["+", "I know which situations tend to make me stressed or upset."],
    ["-", "I'm often surprised by how strongly I react to things."],
    ["+", "I understand how my mood affects the way I treat others."],
    ["-", "I find it hard to explain why I feel the way I do."],
    ["+", "I have a clear sense of my own strengths and weaknesses."],
  ],
  SM: [
    ["+", "I can stay calm under pressure."],
    ["+", "When I'm upset, I can pause before I respond."],
    ["-", "I sometimes say things in the heat of the moment that I later regret."],
    ["+", "I recover quickly from setbacks and disappointments."],
    ["-", "When something goes wrong, I find it hard to stop dwelling on it."],
    ["+", "I keep my commitments even when I don't feel like it."],
  ],
  SO: [
    ["+", "I can usually tell how someone feels from their tone or body language."],
    ["+", "I notice when the mood in a room changes."],
    ["-", "I sometimes miss signs that someone is upset."],
    ["+", "I try to see situations from other people's point of view."],
    ["-", "I find it hard to understand why others react the way they do."],
    ["+", "People often come to me when they want to be heard."],
  ],
  RM: [
    ["+", "I can give honest feedback without hurting people."],
    ["+", "I handle disagreements calmly and look for a fair solution."],
    ["-", "I avoid difficult conversations, even when they're needed."],
    ["+", "I find it easy to build trust with new people."],
    ["-", "Conflicts tend to escalate when I'm involved."],
    ["+", "I can help others feel better when they're going through a hard time."],
  ],
};
const eq = interleave(EQ_ITEMS).map(([area, [scoreDirection, question]], i) => ({
  question,
  area,
  areaName: EQ_NAMES[area],
  scoreDirection,
  order: i + 1,
}));

module.exports = { mbti, perma, iq, eq };
