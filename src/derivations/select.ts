import type { Derive, Path, PathValue } from "../core/types";

export type Selected<T, M extends Record<string, string>> = {
  -readonly [K in keyof M]: PathValue<T, M[K]>;
};

const read = (data: unknown, keys: string[]) =>
  keys.reduce<unknown>(
    (value, key) =>
      value !== null && typeof value === "object" && Object.hasOwn(value, key)
        ? (value as Record<string, unknown>)[key]
        : undefined,
    data,
  );

export const select = <T, const M extends Record<string, Path<T>>>(
  paths: M,
): Derive<T, Selected<T, M>> => {
  const entries = Object.entries(paths).map(
    ([key, path]) => [key, (path as string).split(".")] as const,
  );

  return (data) => {
    const result: Record<string, unknown> = {};

    for (const [key, keys] of entries) result[key] = read(data, keys);

    return result as Selected<T, M>;
  };
};
