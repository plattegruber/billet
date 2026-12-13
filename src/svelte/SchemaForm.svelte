<script lang="ts">
  // The fields of a form an agent asks for, as native, uncontrolled controls. Put it in your own <form novalidate>,
  // read it on submit with readSchemaForm(form, fields), and pass the `errors` that gives back in here.
  import { schemaForm, type SchemaFormProps } from "../core/ui/schema-form";
  import View from "./View.svelte";

  interface Props extends Omit<SchemaFormProps, "idPrefix"> {
    /** A base for the ids of the controls. Left out, one that is unique in the page is made. */
    idPrefix?: string;
  }
  let { idPrefix, ...props }: Props = $props();
  const id = $props.id();
</script>

<View node={schemaForm({ ...props, idPrefix: idPrefix ?? id })} />
