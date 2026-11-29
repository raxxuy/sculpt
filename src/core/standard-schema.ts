import { ValidationError } from "./errors";

export type StandardSchemaIssue = {
  readonly message: string;
  readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }>;
};

export type StandardSchemaResult<Output> =
  | { readonly value: Output; readonly issues?: undefined }
  | { readonly issues: ReadonlyArray<StandardSchemaIssue> };

export type StandardSchemaV1<Input = unknown, Output = Input> = {
  readonly "~standard": {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (
      value: unknown,
    ) => StandardSchemaResult<Output> | Promise<StandardSchemaResult<Output>>;
    readonly types?: { readonly input: Input; readonly output: Output };
  };
};

export type InferOutput<S extends StandardSchemaV1> = NonNullable<
  S["~standard"]["types"]
>["output"];

const describe = ({ message, path }: StandardSchemaIssue) => {
  const keys = path?.map((segment) =>
    String(typeof segment === "object" ? segment.key : segment),
  );

  return keys?.length ? `${keys.join(".")}: ${message}` : message;
};

export const check = <S extends StandardSchemaV1>(
  schema: S,
  data: unknown,
): InferOutput<S> => {
  const result = schema["~standard"].validate(data);

  if (result instanceof Promise) {
    throw new Error("Async schemas are not supported");
  }

  if (result.issues) {
    throw new ValidationError(
      result.issues.map(describe).join("; "),
      result.issues,
    );
  }

  return result.value;
};
