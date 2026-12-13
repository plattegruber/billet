import { cn } from "../cn";
import { CONTROL_AUTOSIZE, CONTROL_BARE, CONTROL_FRAME, controlBorder } from "./field";

export interface InputGroupOptions {
  /** Draws the frame in the fail tone. Also set `aria-invalid` on the control inside. */
  invalid?: boolean;
  size?: "sm" | "md";
  class?: string;
}

export interface InputGroupControlOptions {
  /** For a `<textarea>`: one line tall, growing with its text to about nine lines, then scrolling. */
  multiline?: boolean;
  class?: string;
}

/**
 * Classes for the control inside an input group: a bare `<input>` or `<textarea>` with no frame of its own,
 * because the group draws it. `<input className={inputGroupControlClass()} />`.
 */
export function inputGroupControlClass({ multiline, class: className }: InputGroupControlOptions = {}) {
  return cn(
    // the side padding belongs to the control, not the frame, so a press anywhere beside the text lands in it
    "min-w-0 flex-1 self-stretch bg-transparent px-(--group-pad)",
    CONTROL_BARE,
    // 7px + one 20px line + 7px fills the 34px inside a 36px frame
    multiline && cn(CONTROL_AUTOSIZE, "py-1.75 leading-5"),
    className,
  );
}

/**
 * Classes for an input group: one frame around a bare control and the things attached to it (a leading icon, a
 * unit, a trailing button). The frame takes the focus ring when the control has focus, dims when the control is
 * disabled and turns into a well when it is `readonly`; a button in an addon keeps its own ring and disabled look.
 */
export const INPUT_GROUP = {
  root: ({ invalid, size = "md", class: className }: InputGroupOptions = {}) =>
    cn(
      "flex w-full min-w-0 items-center",
      CONTROL_FRAME,
      "has-[:is(input,textarea,select):focus-visible]:border-ink has-[:is(input,textarea,select):focus-visible]:focus-ring has-[:is(input,textarea,select):disabled]:opacity-45",
      // a read-only control sits in a well, as a read-only Input does; here the well is the whole frame
      "has-[[readonly]]:bg-sunk",
      size === "sm" ? "min-h-7 text-xs [--group-pad:--spacing(2)]" : "min-h-9 text-sm [--group-pad:--spacing(2.5)]",
      controlBorder(invalid),
      className,
    ),
  /** The bare control, single line. For a text area use `inputGroupControlClass({ multiline: true })`. */
  control: inputGroupControlClass(),
  /** A slot before or after the control. It does not shrink; a button in it sits 3px inside the frame. */
  addon:
    "flex shrink-0 items-center gap-1 text-ink-3 first:pl-(--group-pad) last:pr-(--group-pad) has-[button]:py-0.75 has-[button]:first:pl-0.75 has-[button]:last:pr-0.75",
};
