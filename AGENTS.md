# Development guide

You own this codebase. The development here is exclusively agent driven. Don't take shortcuts unless we need them for very good reasons. Always prefer the right solution that offers type safety, good programming patterns and scalability.

## Generic coding guidelines

- never use `any` or some other type of non-type-safe method. TypeSafety is a MUST. If we cannot express what we want in TS (maybe via a 3rd party) use `unknown` and parse with zod so we still have type safety
- function should always have a verb in their name. A function does something. Example: `getFirstName`, `saveProgress`, `verifySubmission`.
- functions not exported from a file (and thus private to it) should be towards the end of the file. JavaScript has hoisting. This way, exports are towards the top
- when using `switch` over a fixed set of fields such as an enum, always make sure the `default` branch does `satisfies never`. This way if we add a new value to the enum we will be forced to handle it by TS compile errors. Example below:

```ts
default: {
    const unhandled = value satisfies never;
    logger.error({ value: unhandled }, "Forgot to handle all values");
    return "some default"
}
```

- never put logic into `index.ts` or `index.tsx` files because their name doesn't tell us what the file is about. At most use those as barrel exports
- index an array with `.at()`, never with `[0]`
- return `null` when a function finds nothing, not `undefined`. Later if you do `if` checks, prefer the `!= null` or `== null` this way you can catch both `null` and `undefined`
- name a variable after what it holds, never after how you got it or a generic word. Prefer minimum 2 words with camelCase. Examples: `logFile`, `firstName`, `githubCursor`, `githubEventStreamDurableObject`. If a field or variable needs a comment to say what kind of thing it is (a URL, a path, an id, a count), rename it instead and drop the comment. Do not be cheap when it comes to naming things.
- when commenting a function, put a general description of what it does above the function, then put a JSDoc-style comment above each param to say what it does or means

## Design

- before changing how anything looks, read `docs/design-system.md`. Use its utilities and the components in `apps/web/src/components/ui`; do not restyle them where they are used

## Linting

- `pnpm lint` runs Biome. It enforces most of the rules above; the ones Biome lacks are GritQL plugins in `biome-plugins/`
- `biome.jsonc` lists the files that already broke a rule when it was turned on. When you fix a file, take it off the list. Never add a file to a list
- a `biome-ignore` comment needs a reason that holds, not "too much work"

## Git operations

- never amend existing commits
- when making updates to a branch/PR, prefer pushing on top as PRs will be squashed anyway before merging on main
- never use git worktrees — switch branches in the one checkout, and if a running dev server or daemon is in the way, ask for it to be closed

## Tests

- never mock the database — a test that needs one is an integration test
- never test private functions, or export a private function just to test it
