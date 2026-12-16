<script lang="ts">
  // The box a reader writes to the agent in, and the one button beside it: Send while the agent is idle, Stop while a
  // turn runs (the same button, so focus stays on it). Enter sends and Shift+Enter adds a line; the line under the box
  // says so. While a turn runs the text can still be written and is kept; without `onStop` the button stays Send and
  // waits for the turn to end. `disabled` is for a chat with no session.
  // Everything else a <textarea> takes goes to the text area, and `element` is the text area; `class` is the root's.
  import { untrack, type Snippet } from "svelte";
  import type { HTMLTextareaAttributes } from "svelte/elements";
  import {
    attachComposer,
    attachComposerButton,
    CHAT_COMPOSER,
    composerEnterKey,
    composerHint,
    composerState,
    isAppleKeyboard,
    isCoarsePointer,
    restoredDraft,
    sendComposer,
    setComposerText,
    writeComposerText,
    type ComposerStateOptions,
    type ComposerSubmitOn,
  } from "../core/chat/chat-composer";
  import { cn } from "../core/cn";
  import {
    attachCommands,
    commandBoxAttrs,
    commandList,
    COMMANDS,
    COMMANDS_CLOSED,
    type CommandMenu,
    type SlashCommand,
  } from "../core/ui/commands";
  import { icon } from "../core/ui/icon";
  import InputGroup from "./InputGroup.svelte";
  import View from "./View.svelte";

  type Owned = "class" | "value" | "defaultValue" | "rows" | "children" | "aria-label" | "bind:value" | "bind:this";
  interface Props extends ComposerStateOptions, Omit<HTMLTextareaAttributes, Owned> {
    /**
     * The text (bindable), when you hold it yourself. Change it and the box shows it, with the caret kept where it was
     * while the reader is in the box. Leave it out and the box holds it.
     */
    value?: string;
    /** The text the box starts with, when it holds the text itself. */
    defaultValue?: string;
    /** Called with the text when the reader changes it, and with "" once it has been sent. */
    onChange?: (text: string) => void;
    /** Send this text (never blank). Return `false`, or a promise that rejects or resolves to `false`: not sent, the text stays or comes back. */
    onSubmit: (text: string) => unknown;
    /** The reader pressed Stop while a turn runs. */
    onStop?: () => void;
    /** The accessible name of the box. */
    label: string;
    /** Which key sends. Default `auto`: Enter, except where the pointer is a finger. */
    submitOn?: ComposerSubmitOn;
    /** Shown inside the frame before the text: an attach button, a mode menu (`side="top"`). */
    start?: Snippet;
    /** Shown inside the frame after the text. */
    end?: Snippet;
    /** The line under the box, in the app's own words while it owns the state ("Recording · 0:12"). Leave it out: which key sends. */
    hint?: string;
    /** Commands offered when the reader types "/" at the start or after a space: a list above the box. Enter then takes one, and does not send. */
    commands?: SlashCommand[];
    /** A command was taken from the list: its `/label ` is in the box already. */
    onCommand?: (id: string) => void;
    /** The text area itself (bindable). */
    element?: HTMLTextAreaElement;
    class?: string;
  }
  let {
    value = $bindable(),
    defaultValue,
    onChange,
    onSubmit,
    onStop,
    turn,
    questions,
    label,
    disabled,
    submitOn,
    start,
    end,
    hint,
    commands,
    onCommand,
    element = $bindable(),
    class: className,
    ...rest
  }: Props = $props();
  const id = $props.id();
  const listId = `${id}-commands`;
  let menu = $state.raw<CommandMenu>(COMMANDS_CLOSED);
  const offered = $derived(commands !== undefined);
  // The text while nobody else holds it. A value that is not bound lasts only until the parent renders again, so it
  // cannot be the one place the text lives.
  let own = $state(untrack(() => defaultValue) ?? "");
  // What the text area starts with. After that it is never Svelte's to write: a text you hold is written by
  // `writeComposerText`, so the caret stays where the reader had it.
  const initial = untrack(() => value ?? own);
  const now = $derived(composerState({ turn, questions, stop: onStop !== undefined }));
  // what the pointer and the keyboard are is only known in the page
  let coarse = $state(false);
  let apple = $state(false);
  $effect(() => {
    coarse = isCoarsePointer();
    apple = isAppleKeyboard();
  });

  let button: HTMLButtonElement;
  // The text area as it was mounted. `element` is the parent's to bind: one that does not bind it, and spreads its
  // props, takes the value back whenever they change, so nothing here reads it after the start.
  let box: HTMLTextAreaElement;
  // The controllers read the props when a key or the button is pressed, so they are attached once.
  $effect(() =>
    untrack(() => {
      const el = (box = element!);
      // first, so an Enter that takes a command is the menu's and never also a send
      const offCommands = attachCommands(el, {
        commands: () => commands ?? [],
        listId,
        onMenu: (next) => (menu = next),
        onCommand: (picked) => onCommand?.(picked),
      });
      // the text is the reader's: it is written the way typing writes it, so whoever holds it hears of the change
      const send = (text: string) =>
        sendComposer(text, (sent) => onSubmit(sent), {
          clear: () => setComposerText(el, ""),
          restore: (sent) => setComposerText(el, restoredDraft(sent, el.value)),
        });
      const offKeys = attachComposer(el, {
        onSubmit: send,
        canSubmit: () => now.submit,
        get submitOn() {
          return submitOn;
        },
      });
      const offButton = attachComposerButton(button, {
        action: () => now.action,
        onSend: () => send(el.value),
        onStop: () => onStop?.(),
      });
      // what the reader writes goes to whoever holds the text
      const input = () => {
        own = value = el.value;
        onChange?.(el.value);
      };
      el.addEventListener("input", input);
      return () => {
        offCommands();
        offKeys();
        offButton();
        el.removeEventListener("input", input);
      };
    }),
  );
  // a text you hold is written into the box when it changes, and sized again where the browser does not do it
  $effect(() => {
    const text = value ?? own;
    untrack(() => writeComposerText(box, text));
  });
</script>

<div class={CHAT_COMPOSER.root(cn(offered && COMMANDS.anchor, className))}>
  {#if offered}<View node={commandList({ id: listId, menu })} />{/if}
  <div class={CHAT_COMPOSER.row}>
    <InputGroup {start} {end} class={CHAT_COMPOSER.group}>
      <textarea
        {...rest}
        {...offered ? commandBoxAttrs(menu, listId) : {}}
        bind:this={element}
        rows="1"
        aria-label={label}
        aria-describedby="{id}-hint"
        enterkeyhint={composerEnterKey(submitOn, coarse)}
        {disabled}
        value={initial}
        class={CHAT_COMPOSER.control}></textarea>
    </InputGroup>
    <button
      bind:this={button}
      type="button"
      data-part="action"
      {disabled}
      aria-disabled={now.disabled || undefined}
      class={CHAT_COMPOSER.action(now.variant)}
    >
      <View node={icon({ name: now.icon })} />{now.label}
    </button>
  </div>
  <p id="{id}-hint" data-part="hint" class={CHAT_COMPOSER.hint}>
    {composerHint(submitOn, coarse, { submit: now.submit, apple, hint })}
  </p>
</div>
