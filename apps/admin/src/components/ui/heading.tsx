interface HeadingProps {
  title: string;
  description: string;
}

export function Heading({ title, description }: HeadingProps) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">
          {title}
        </h1>
      </div>
      {description ? (
        <p className="text-muted-foreground mt-1 text-sm text-pretty">
          {description}
        </p>
      ) : null}
    </div>
  );
}
