<script lang="ts">
  // A parent that hands its props on without binding the element, and renders again with new ones: Svelte takes an
  // unbound bindable prop back when such a parent updates.
  import ScrollFollow from "../../src/svelte/ScrollFollow.svelte";
  let held = $state.raw<{ label?: string; threshold?: number }>({ label: "Log", threshold: 8 });
  export function set(next: { label?: string; threshold?: number }) {
    held = { ...held, ...next };
  }
</script>

<ScrollFollow {...held}>text</ScrollFollow>
