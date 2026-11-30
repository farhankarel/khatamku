import { SetupProvider } from "@/components/setup/SetupProvider";

export default function SetupLayout({ children }: { children: React.ReactNode }) {
  return <SetupProvider>{children}</SetupProvider>;
}
