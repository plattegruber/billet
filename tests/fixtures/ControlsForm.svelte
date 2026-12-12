<script lang="ts">
  import Checkbox from "../../src/svelte/Checkbox.svelte";
  import Switch from "../../src/svelte/Switch.svelte";
</script>

<form>
  <Checkbox name="review" value="yes" checked required aria-describedby="why">Review</Checkbox>
  <Switch name="live" checked>Live</Switch>
  <p id="why">Why</p>
</form>
