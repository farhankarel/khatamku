/** Re-mounts on every navigation: a soft fade between screens (opacity only, ~220ms). */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
