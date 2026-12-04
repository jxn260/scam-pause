/** Fraction (0..1) of items placed in their correct position. */
export function scoreOrder(correct: string[], answer: string[]): number {
  if (!correct.length) return 0;
  let hits = 0;
  correct.forEach((item, i) => {
    if (answer[i] === item) hits++;
  });
  return hits / correct.length;
}

/** Combine per-question scores (0..1) into a 0..100 check score. */
export function checkScore(perQuestion: number[]): number {
  if (!perQuestion.length) return 0;
  return Math.round((perQuestion.reduce((a, b) => a + b, 0) / perQuestion.length) * 100);
}
