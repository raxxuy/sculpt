import { describe, expectTypeOf, it } from "vitest";
import {
  type Pipeline,
  type StandardSchemaV1,
  sculpt,
  type Transform,
} from "../src";
import {
  asof,
  assert,
  defaults,
  type Extended,
  extend,
  omit,
  parse,
  pick,
  rename,
  select,
} from "../src/derivations";
import {
  at,
  compose,
  each,
  eachWhen,
  insert,
  validate,
  when,
} from "../src/transforms";

describe("types", () => {
  it("transform rejects a callback that adds a key", () => {
    // @ts-expect-error extra key
    sculpt({ a: 1 }).transform((d) => ({ ...d, b: 2 }));
  });

  it("derive sets Output to exactly R", () => {
    const out = sculpt(1)
      .derive((n) => ({ n }))
      .run();

    expectTypeOf(out).toEqualTypeOf<{ n: number }>();
  });

  it("run() with no args is an error without default data", () => {
    // @ts-expect-error missing input
    sculpt<number>().run();
  });

  it("use requires matching input", () => {
    // @ts-expect-error string pipeline on number output
    sculpt(1).use(sculpt<string>());
  });

  it("at infers paths and rejects bad ones", () => {
    type D = { a: { b: number } };

    expectTypeOf(at<D, "a.b">("a.b", (n) => n)).toEqualTypeOf<Transform<D>>();
    // @ts-expect-error invalid path
    at<D, "a.c">("a.c", (n) => n);
    // @ts-expect-error leaf cannot change type
    at<D, "a.b">("a.b", (n) => String(n));
  });

  it("compose infers T and rejects key-adding fns", () => {
    type D = { a: { b: number } };
    const inferred: Transform<D> = compose(at("a.b", (n) => n + 1));
    expectTypeOf(inferred).toEqualTypeOf<Transform<D>>();
    // @ts-expect-error extra key
    const _bad: Transform<{ a: number }> = compose((d) => ({ ...d, b: 1 }));
  });

  it("each/eachWhen/when reject shape-changing fns; predicates reject async", () => {
    const addKey = (d: { a: number }) => ({ ...d, b: 1 });
    const asyncPredicate = async () => true;
    const identity = (n: number) => n;

    // @ts-expect-error extra key
    const _t0: Transform<{ a: number }[]> = each(addKey);
    // @ts-expect-error extra key
    const _t1: Transform<{ a: number }[]> = eachWhen(() => true, addKey);
    // @ts-expect-error extra key
    const _t2: Transform<{ a: number }> = when(() => true, addKey);
    // @ts-expect-error async predicate
    validate<number>(asyncPredicate, "m");
    // @ts-expect-error async predicate
    when<number, number>(asyncPredicate, identity);
  });

  it("pick/omit reject unknown keys and return Pick/Omit", () => {
    type D = { a: number; b: string };
    // @ts-expect-error unknown key
    pick<D, "z">("z");
    // @ts-expect-error unknown key
    omit<D, "z">("z");
    expectTypeOf(pick<D, "a">("a")).returns.toEqualTypeOf<Pick<D, "a">>();
    expectTypeOf(omit<D, "a">("a")).returns.toEqualTypeOf<Omit<D, "a">>();
  });

  it("select infers path values and rejects bad paths", () => {
    type D = { id: number; user: { name: string } };
    const out = sculpt<D>()
      .derive(select({ name: "user.name", id: "id" }))
      .run({ id: 1, user: { name: "x" } });

    expectTypeOf(out).toEqualTypeOf<{ name: string; id: number }>();
    // @ts-expect-error invalid path
    sculpt<D>().derive(select({ name: "user.nope" }));
  });

  it("assert narrows to the guarded type", () => {
    type U = { kind: "a"; a: number } | { kind: "b" };
    const out = sculpt<U>()
      .derive(
        assert((d): d is Extract<U, { kind: "a" }> => d.kind === "a", "m"),
      )
      .run({ kind: "a", a: 1 });

    expectTypeOf(out).toEqualTypeOf<{ kind: "a"; a: number }>();
  });

  it("transform when option is typed by data and params", () => {
    sculpt<number>()
      .params<{ min: number }>()
      .transform("x", (n) => n, { when: (n, { params }) => n > params.min });
    // @ts-expect-error wrong data type
    sculpt(1).transform("x", (n) => n, { when: (s: string) => s === "" });
  });

  it("params(schema) infers the params type", () => {
    const schema = {} as StandardSchemaV1<unknown, { factor: number }>;
    sculpt(1)
      .params(schema)
      .transform((n, { params }) => {
        expectTypeOf(params).toEqualTypeOf<{ factor: number }>();
        return n;
      });
    const _bind = () =>
      // @ts-expect-error wrong params
      sculpt(1).params(schema).with({ factor: "x" });
  });

  it("asof attaches an optional source item and checks keys", () => {
    type P = { time: number; bpm: number };
    type D = { points: P[]; objects: { time: number }[] };
    const out = sculpt<D>()
      .derive(asof("objects", "points", { by: "time", as: "point" }))
      .run({ points: [], objects: [] });

    expectTypeOf(out.objects).toEqualTypeOf<
      { time: number; point: P | undefined }[]
    >();

    type E = D & { other: { time: number; id: string }[] };
    const again = sculpt<E>()
      .derive(asof("objects", "points", { by: "time", as: "point" }))
      .derive(asof("objects", "other", { by: "time", as: "point" }))
      .run({ points: [], objects: [], other: [] });

    expectTypeOf(again.objects[0]?.point).toEqualTypeOf<
      { time: number; id: string } | undefined
    >();
    // @ts-expect-error unknown key
    sculpt<D>().derive(asof("objects", "points", { by: "nope", as: "p" }));
  });

  it("insert types items, by and same from the path", () => {
    type D = { points: { time: number; kind: string }[] };
    sculpt<D>().transform(
      insert("points", () => [{ time: 1, kind: "sv" }], {
        by: "time",
        same: (a, b) => a.kind === b.kind,
      }),
    );
    // @ts-expect-error unknown key
    sculpt<D>().transform(insert("points", () => [], { by: "nope" }));
    const missingKind = () => [{ time: 1 }];
    // @ts-expect-error wrong item shape
    sculpt<D>().transform(insert("points", missingKind, { by: "time" }));
  });

  it("extend overwrites a key with its new type", () => {
    type D = { a: number; b: string };
    const f = extend<D, { a: string }>({ a: (d) => String(d.a) });

    expectTypeOf(f).returns.toEqualTypeOf<Extended<D, { a: string }>>();
    expectTypeOf(f).returns.toEqualTypeOf<{ a: string; b: string }>();
  });
});

describe("no async support", () => {
  it("transform rejects a callback returning a promise", () => {
    const async = async (n: number) => n;
    // @ts-expect-error promises are not allowed
    sculpt(1).transform(async);
  });

  it("derive does not unwrap promises", () => {
    const out = sculpt(1)
      .derive(async (n) => n)
      .run();

    expectTypeOf(out).toEqualTypeOf<Promise<number>>();
  });

  it("has no runAsync or traceAsync", () => {
    expectTypeOf(sculpt(1)).not.toHaveProperty("runAsync");
    expectTypeOf(sculpt(1)).not.toHaveProperty("traceAsync");
  });

  it("exports Pipeline as a type", () => {
    const build = (p: Pipeline<number>): Pipeline<number, string> =>
      p.derive(String);

    expectTypeOf(build).returns.toEqualTypeOf<Pipeline<number, string>>();
  });
});

describe("extend function form", () => {
  it("produces Extended<T, R> and overwrites with the new type", () => {
    type D = { a: number; b: string };
    const f = extend((d: D) => ({ a: String(d.a), c: true }));

    expectTypeOf(f).returns.toEqualTypeOf<{
      a: string;
      b: string;
      c: boolean;
    }>();
  });
});

describe("rename and defaults", () => {
  type D = { a: number; b?: string };

  it("rename maps keys, keeps optionality and rejects unknown keys", () => {
    expectTypeOf(rename<D, { b: "c" }>({ b: "c" })).returns.toEqualTypeOf<{
      a: number;
      c?: string;
    }>();
    // @ts-expect-error unknown key
    sculpt<D>({ a: 1 }).derive(rename({ a: "n", z: "c" }));
  });

  it("rename types a collision as the renamed value and supports swaps", () => {
    type E = { a: number; b: string };
    const base = sculpt<E>({ a: 1, b: "" });

    expectTypeOf(base.derive(rename({ a: "b" })).run()).toEqualTypeOf<{
      b: number;
    }>();
    expectTypeOf(base.derive(rename({ a: "b", b: "a" })).run()).toEqualTypeOf<{
      a: string;
      b: number;
    }>();
  });

  it("defaults makes keys required and rejects unknown keys or bad values", () => {
    expectTypeOf(defaults<D, { b: string }>({ b: "x" })).returns.toEqualTypeOf<{
      a: number;
      b: string;
    }>();
    // @ts-expect-error unknown key
    defaults<D, { z: number }>({ z: 1 });
    // @ts-expect-error wrong value type
    defaults<D, { b: number }>({ b: 1 });
  });

  it("infers from the pipeline", () => {
    const out = sculpt<D>({ a: 1 })
      .derive(defaults({ b: "x" }))
      .derive(rename({ a: "n" }))
      .run();

    expectTypeOf(out).toEqualTypeOf<{ n: number; b: string }>();
  });
});

describe("parse", () => {
  it("outputs the schema output type from any pipeline", () => {
    const schema = {} as StandardSchemaV1<string, { id: number }>;

    const pipeline = sculpt(1).derive(parse(schema));

    expectTypeOf(pipeline.run).returns.toEqualTypeOf<{ id: number }>();
  });
});

describe("params", () => {
  const base = sculpt<number>()
    .params<{ factor: number }>()
    .transform((n, { params }) => n * params.factor);

  it("requires with before running and types the params", () => {
    // @ts-expect-error params not bound
    const _unbound = () => base.run(1);
    // @ts-expect-error wrong params
    base.with({ factor: "2" });
    expectTypeOf(base.with({ factor: 2 }).run).returns.toEqualTypeOf<number>();
  });

  it("use merges params and requires binding again", () => {
    const other = sculpt<number>().params<{ offset: number }>();
    const merged = base.with({ factor: 2 }).use(other);

    // @ts-expect-error new params not bound
    const _unbound = () => merged.run(1);
    // @ts-expect-error missing offset
    merged.with({ factor: 2 });
    merged.with({ factor: 2, offset: 1 }).run(1);
  });

  it("use keeps a bound pipeline bound when the other has no params", () => {
    base.with({ factor: 2 }).use(sculpt<number>()).run(1);
  });
});
