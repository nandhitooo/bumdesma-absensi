const VARIANTS = {
  primary: "bg-primary text-white hover:bg-primary/90",
  danger: "bg-danger text-white hover:bg-danger/90",
  secondary:
    "bg-surface text-text border border-border hover:bg-background",
  ghost: "bg-transparent text-text-2 hover:bg-primary-soft hover:text-primary",
  row: "bg-transparent text-text-2 hover:bg-primary-soft hover:text-text",
  rowDanger: "bg-transparent text-danger hover:underline",
};

const SIZES = {
  md: "h-9 px-3.5 text-sm",
  sm: "h-8 px-2.5 text-sm",
  xs: "h-7 px-2 text-xs",
};

export default function Button({
  variant = "primary",
  size = "md",
  type = "button",
  className = "",
  ...props
}) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-control font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
        VARIANTS[variant] || VARIANTS.primary
      } ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    />
  );
}
