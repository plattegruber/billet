<script lang="ts" generics="P extends Record<string, unknown>">
  // Mounts one component with props a test can replace. The props are held raw: a chat's state is compared by
  // identity, so it must reach the component as the very objects the test handed over, not as proxies of them.
  import { untrack, type Component } from "svelte";
  let { component, initial }: { component: Component<P>; initial: P } = $props();
  let held = $state.raw(untrack(() => initial));
  /** Replaces some props, as a parent that renders again would. Follow with `flushSync()`. */
  export function set(next: Partial<P>) {
    held = { ...held, ...next };
  }
  const Shown = $derived(component);
</script>

<Shown {...held} />
