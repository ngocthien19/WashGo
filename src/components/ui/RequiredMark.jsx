export default function RequiredMark({ required = true }) {
  return required ? (
    <span
      aria-hidden="true"
      className="ml-1 text-destructive"
    >
      *
    </span>
  ) : null
}
