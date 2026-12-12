import { useId } from "react";
import { isoScene, type IsoSceneProps as CoreIsoSceneProps } from "../core/iso/scene";
import { render, type ReactProps } from "./view";

export type IsoSceneProps = ReactProps<CoreIsoSceneProps>;
/** The isometric canvas. Pass `parts` built with the core's `iso*` functions, in any order. */
export function IsoScene({ className, ...props }: IsoSceneProps) {
  const id = useId();
  return render(isoScene({ ...props, class: className }, `bl${id}`));
}
