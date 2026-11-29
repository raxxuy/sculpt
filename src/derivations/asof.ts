import { activeAt } from "../core/lookup";
import type { Derive } from "../core/types";
import type { Extended } from "./extend";

type Item<A> = A extends readonly (infer I)[] ? I : never;

type ArrayKey<T> = {
  [K in keyof T & string]: T[K] extends readonly unknown[] ? K : never;
}[keyof T & string];

export type Joined<
  T,
  Target extends keyof T,
  Source extends keyof T,
  As extends string,
> = {
  [K in keyof T]: K extends Target
    ? Extended<Item<T[K]>, { [P in As]: Item<T[Source]> | undefined }>[]
    : T[K];
};

export const asof =
  <
    T,
    Target extends ArrayKey<T>,
    Source extends ArrayKey<T>,
    By extends keyof Item<T[Target]> & keyof Item<T[Source]> & string,
    As extends string,
  >(
    target: Target,
    source: Source,
    options: { by: By; as: As },
  ): Derive<T, Joined<T, Target, Source, As>> =>
  (data) => {
    const { by, as } = options;
    const points = data[source] as Record<string, number>[];
    const items = data[target] as Record<string, number>[];
    let position = -1;
    let last = -Infinity;

    const find = (value: number) => {
      if (!(value >= last)) return activeAt(points, by, value);

      while ((points[position + 1]?.[by] ?? Infinity) <= value) position++;
      last = value;

      return points[position];
    };

    return {
      ...data,
      [target]: items.map((item) => ({
        ...item,
        [as]: find(item[by] as number),
      })),
    } as Joined<T, Target, Source, As>;
  };
