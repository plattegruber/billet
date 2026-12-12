import { useId } from "react";
import { factoryFloor, isoScene, type FactoryFloorProps as CoreFactoryFloorProps, type IsoSceneProps as CoreIsoSceneProps } from "@/core";
import { render, type ReactProps } from "./view";

export type IsoSceneProps = ReactProps<CoreIsoSceneProps>;
/** The isometric canvas. Pass `parts` built with the core's `iso*` functions, in any order. */
export function IsoScene({ className, ...props }: IsoSceneProps) {
  const id = useId();
  return render(isoScene({ ...props, class: className }, `bl${id}`));
}

export type FactoryFloorProps = ReactProps<CoreFactoryFloorProps>;
/** A whole production line drawn from a `stations` array. */
export function FactoryFloor({ className, ...props }: FactoryFloorProps) {
  return <IsoScene {...factoryFloor(props)} className={className} />;
}
