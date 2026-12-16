/** Switching sections of a Prep Space animates only the section, not the header and tabs. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
