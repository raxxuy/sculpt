export const activeAt = <T extends Record<K, number>, K extends PropertyKey>(
  items: readonly T[],
  by: K,
  value: number,
): T | undefined => {
  let low = 0;
  let high = items.length;

  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((items[middle] as T)[by] <= value) low = middle + 1;
    else high = middle;
  }

  return items[low - 1];
};
