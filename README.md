# Sculpt

Sculpt is a small, domain-agnostic library for transforming structured data through ordered, composable steps.

Early development. The API may change.

## Usage

```ts
import { sculpt } from "@raxxuy/sculpt";

const result = sculpt({ price: 10, qty: 3 })
  .transform((d) => ({ ...d, qty: d.qty + 1 }))
  .derive((d) => ({ total: d.price * d.qty }))
  .run(); // { total: 40 }
```

`sculpt(data)` creates an immutable pipeline with default data. `sculpt<T>()` has none, so you pass the input to `run`.
Every builder method returns a new pipeline; branching never affects the original.

### transform

A transform returns the same shape it received. Name it to depend on others with `after`:

```ts
sculpt(0)
  .transform("report", (n) => n * 2, { after: ["load"] })
  .transform("load", (n) => n + 1)
  .run(); // load runs first
```

Ordering: transforms with no unmet dependencies run in declaration order. A transform becomes ready when its last
dependency has run and is queued behind the ones already ready (FIFO). Dependencies only resolve within their own scope
(the run of transforms between two `derive` calls), and names must be unique within a scope.

A named transform also takes `when: (data, context) => boolean`; when it returns false, the step passes its input
through unchanged.

### derive

`derive(fn)` may change the data's shape. Later transforms see the new shape. Each `derive` closes a scope.

### use

`use(other)` appends another pipeline's steps (its default data is ignored). Callbacks are not run while composing.

### params

`params<P>()` declares parameters; `with(params)` binds them and returns a new pipeline. Every step, including those
inside helpers, receives them as `context.params`. `run` and `trace` are type errors until params are bound. `use`
merges the other pipeline's params.
`params(schema)` takes a Standard Schema instead: the params type is inferred, and `with` throws a `ValidationError` on
invalid params.

```ts
const scale = sculpt<number>()
  .params<{ factor: number }>()
  .transform((n, { params }) => n * params.factor);

scale.with({ factor: 2 }).run(3); // 6
```

### run, trace, inspect

- `run(input?)` runs the pipeline. An explicit `undefined` counts as input.
- `trace(input?)` returns `{ result, steps }`; each step has `index`, `kind`, `name?`, `durationMs`, `input`, `output`.
- `inspect()` returns the declared and execution order, scope and dependencies without running anything.

### Errors

Duplicate names, unknown dependencies and cycles throw. `.derive()` and `.use()` check every scope they close, so
they throw at that call. The last, still-open scope is checked on the first `run`, `trace` or `inspect` (a transform may
still name a dependency declared later). Calling `inspect()` once validates a whole pipeline without running it.

A step that throws during `run` or `trace` is rethrown as a `StepError` with `index`, `kind`, `step` (its name) and the
original error as `cause`. From `trace` it also carries the completed `steps`.

## Transforms

`@raxxuy/sculpt/transforms`: `at`, `compose`, `each`, `eachWhen`, `when`, `validate`, `insert`. They are pure and
return the same reference when nothing changes.

```ts
import { at, each, validate, when } from "@raxxuy/sculpt/transforms";

sculpt({ user: { score: 1 }, tags: ["a"] })
  .transform(validate((d) => d.tags.length > 0, "tags required"))
  .transform(at("user.score", (n) => n + 1))
  .run();
```

## Derivations

`@raxxuy/sculpt/derivations`: `pick`, `omit`, `extend`, `rename`, `defaults`, `parse`, `select`, `assert`, `asof`. They
only read own properties and return a new object, except `assert`, which narrows the type and returns the same
reference.

```ts
import { extend, omit, pick } from "@raxxuy/sculpt/derivations";

sculpt({ id: 1, items: [1, 2], secret: "s" })
  .derive(omit("secret"))
  .derive(extend({ count: (d) => d.items.length })) // one function per field
  .derive(
    extend((d) => {
      const total = d.items.reduce((a, b) => a + b, 0);
      return { total, avg: total / d.count }; // shared work, one call
    }),
  )
  .derive(pick("id", "total"))
  .run();
```

An arrow returning an object literal needs parentheses: `(d) => ({ a: 1 })`.

## Sorted lookups

`activeAt(items, by, value)` returns the last item whose `by` is at most `value` (ties: the last one), or `undefined`.
`items` must be sorted by `by`. It reads the array as it is now, so nothing goes stale.

`asof(target, source, { by, as })` attaches `activeAt(source, by, item[by])` to each item of `target` as `as`.
`insert(path, (data, context) => items, { by, same? })` merges new items into the array at `path`, which must already be
sorted by `by`. New items go after existing ones with the same key; `same(existing, added)` replaces a match instead.

```ts
import { sculpt } from "@raxxuy/sculpt";
import { asof } from "@raxxuy/sculpt/derivations";
import { insert } from "@raxxuy/sculpt/transforms";

sculpt({
  rates: [
    { at: 0, rate: 1.1 },
    { at: 100, rate: 1.2 },
  ],
  orders: [
    { at: 50, amount: 10 },
    { at: 150, amount: 20 },
  ],
})
  .transform(
    insert("rates", () => [{ at: 100, rate: 1.3 }], {
      by: "at",
      same: () => true,
    }),
  )
  .derive(asof("orders", "rates", { by: "at", as: "rate" }))
  .run(); // orders[1].rate is { at: 100, rate: 1.3 }
```
