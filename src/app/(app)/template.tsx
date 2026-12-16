/** Remounts on every navigation, so each page rises in as you arrive. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
