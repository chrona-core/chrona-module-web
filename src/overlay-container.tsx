import { createContext, useContext, type ComponentProps } from "react";
import { Combobox } from "@base-ui/react/combobox";
import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import { Tooltip } from "@base-ui/react/tooltip";

type Container = ComponentProps<typeof Menu.Portal>["container"];
export const OverlayContainer = createContext<Container>(undefined);
export function useOverlayContainer(container?: Container) {
  const inherited = useContext(OverlayContainer);
  return container === undefined ? inherited : container;
}

export function ComboboxPortal({ container, ...props }: ComponentProps<typeof Combobox.Portal>) {
  return <Combobox.Portal {...props} container={useOverlayContainer(container)} />;
}
export function MenuPortal({ container, ...props }: ComponentProps<typeof Menu.Portal>) {
  return <Menu.Portal {...props} container={useOverlayContainer(container)} />;
}
export function PopoverPortal({ container, ...props }: ComponentProps<typeof Popover.Portal>) {
  return <Popover.Portal {...props} container={useOverlayContainer(container)} />;
}
export function TooltipPortal({ container, ...props }: ComponentProps<typeof Tooltip.Portal>) {
  return <Tooltip.Portal {...props} container={useOverlayContainer(container)} />;
}
