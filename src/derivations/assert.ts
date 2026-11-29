import { ValidationError } from "../core/errors";
import type { Call, Context, ContextArgs, Derive } from "../core/types";

export const assert = <T, U extends T, Params = unknown>(
  guard: (data: T, ...context: ContextArgs<Params>) => data is U,
  message: string,
): Derive<T, U, Params> => {
  const test = guard as unknown as Call<T, boolean, Params>;

  return ((data: T, context?: Context<Params>) => {
    if (!test(data, context)) throw new ValidationError(message);
    return data as U;
  }) as Derive<T, U, Params>;
};
