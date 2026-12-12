/** Props a test can change after mounting: a `$state` object, which only a `.svelte.ts` module may create. */
export function reactive<T extends object>(initial: T): T {
  const props = $state(initial);
  return props;
}
