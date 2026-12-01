import { Logo } from "./Logo";

/**
 * Shared top bar for every screen: [left action] [logo → home] [right action].
 * Pushed below the status bar / notch (see `.safe-top`), and the side actions get a visible
 * circular background so they are easy to see and tap (44px targets).
 */
export function ScreenHeader({ left, right, logoWidth = 80 }: { left?: React.ReactNode; right?: React.ReactNode; logoWidth?: number }) {
  const side =
    "flex w-12 items-center [&>*]:bg-white/10 [&>*]:text-white [&>*]:hover:bg-white/15 [&>*]:active:bg-white/25 [&>*]:ring-1 [&>*]:ring-white/10";
  return (
    <header className="safe-top relative grid grid-cols-[3rem_1fr_3rem] items-center px-3 pb-2">
      <div className={`${side} justify-self-start`}>{left}</div>
      <div className="justify-self-center">
        <Logo home width={logoWidth} />
      </div>
      <div className={`${side} justify-self-end justify-end`}>{right}</div>
    </header>
  );
}

export const ICON_BTN = "press grid size-11 place-items-center rounded-full";
