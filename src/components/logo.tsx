import Link from "next/link";
import { Orbits } from "./orbits";
import { cn } from "@/lib/utils";

export function Logo({ small, className }: { small?: boolean; className?: string }) {
  return (
    <Link href="/" className={cn("inline-flex items-center gap-2 font-bold tracking-tight text-ink", className)}>
      <Orbits className={small ? "size-6" : "size-8"} />
      <span className={small ? "text-base" : "text-xl"}>PrepKit</span>
    </Link>
  );
}
