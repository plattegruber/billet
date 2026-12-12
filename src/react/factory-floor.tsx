import { factoryFloor, type FactoryFloorProps as CoreFactoryFloorProps } from "../core/iso/factory-floor";
import { IsoScene } from "./iso-scene";
import type { ReactProps } from "./view";

export type FactoryFloorProps = ReactProps<CoreFactoryFloorProps>;
/** A whole production line drawn from a `stations` array. */
export function FactoryFloor({ className, ...props }: FactoryFloorProps) {
  return <IsoScene {...factoryFloor(props)} className={className} />;
}
