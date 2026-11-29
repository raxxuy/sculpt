import {
  check,
  type InferOutput,
  type StandardSchemaV1,
} from "../core/standard-schema";
import type { Derive } from "../core/types";

export const parse =
  <S extends StandardSchemaV1>(schema: S): Derive<unknown, InferOutput<S>> =>
  (data) =>
    check(schema, data);
