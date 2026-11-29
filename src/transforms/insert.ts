import type {
  Call,
  Context,
  Fn,
  Path,
  PathValue,
  Transform,
} from "../core/types";
import { at } from "./at";

type Item<A> = A extends readonly (infer I)[] ? I : never;

export type InsertOptions<I> = {
  by: keyof I & string;
  same?: (existing: I, added: I) => boolean;
};

const merge = <I>(
  items: readonly I[],
  added: readonly I[],
  { by, same }: InsertOptions<I>,
): I[] => {
  const key = (item: I) => item[by] as number;
  const sorted = [...added].sort((a, b) => key(a) - key(b));
  const result: I[] = [];
  let i = 0;

  for (const item of sorted) {
    while (i < items.length && key(items[i] as I) <= key(item)) {
      result.push(items[i++] as I);
    }

    for (let j = result.length - 1; j >= 0; j--) {
      const previous = result[j] as I;
      if (key(previous) !== key(item)) break;
      if (same?.(previous, item)) result.splice(j, 1);
    }

    result.push(item);
  }

  return result.concat(items.slice(i));
};

export const insert = <T, P extends Path<T>, Params = unknown>(
  path: P,
  make: Fn<T, readonly Item<PathValue<T, P>>[], Params>,
  options: InsertOptions<Item<PathValue<T, P>>>,
): Transform<T, Params> => {
  type I = Item<PathValue<T, P>>;
  const create = make as Call<T, readonly I[], Params>;

  return ((data: T, context?: Context<Params>) => {
    const added = create(data, context);
    if (added.length === 0) return data;

    const write = at<T, P>(path, ((items: readonly I[]) =>
      merge(items, added, options)) as never);

    return (write as Call<T, T>)(data);
  }) as Transform<T, Params>;
};
