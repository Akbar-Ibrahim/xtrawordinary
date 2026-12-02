export const DOUBLE_SWAP_EXAMPLE_CHAIN = [
  "PURPLE",
  "RUMBLE",
  "MARVEL",
  "RENTAL",
  "CARTON",
] as const;

export type DoubleSwapReplacement = {
  removedLetters: string;
  addedLetters: string;
  addedLetterIndexes: number[];
};

export function getDoubleSwapReplacement(
  previousWord: string,
  nextWord: string,
): DoubleSwapReplacement {
  const remainingLetters = new Map<string, number>();
  for (const letter of previousWord) {
    remainingLetters.set(letter, (remainingLetters.get(letter) ?? 0) + 1);
  }

  const addedLetterIndexes: number[] = [];
  for (const [index, letter] of Array.from(nextWord).entries()) {
    const remaining = remainingLetters.get(letter) ?? 0;
    if (remaining > 0) {
      remainingLetters.set(letter, remaining - 1);
    } else {
      addedLetterIndexes.push(index);
    }
  }

  const removedLetters = Array.from(remainingLetters.entries())
    .flatMap(([letter, count]) => Array.from({ length: count }, () => letter))
    .join("");

  return {
    removedLetters,
    addedLetters: addedLetterIndexes.map((index) => nextWord[index]).join(""),
    addedLetterIndexes,
  };
}
