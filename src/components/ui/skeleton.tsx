import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-md bg-muted-foreground/15 animate-shimmer",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
