import { type ComponentProps } from "react";
import { CALLOUT, calloutHead, calloutRole, type CalloutProps as CoreCalloutProps } from "../core/ui/callout";
import { render, type ReactProps } from "./view";

/** `children` is the actions slot after the text: a retry button, a link. */
export type CalloutProps = ReactProps<CoreCalloutProps> & Omit<ComponentProps<"div">, "title">;
export function Callout({ status, title, detail, className, children, ...props }: CalloutProps) {
  return (
    <div role={calloutRole(status)} {...props} className={CALLOUT.root(status, className)}>
      {render(calloutHead({ status, title, detail }))}
      {children && (
        <div data-part="actions" className={CALLOUT.actions}>
          {children}
        </div>
      )}
    </div>
  );
}
