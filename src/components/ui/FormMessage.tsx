type FormMessageProps = {
  error?: string;
  success?: string;
};

export function FormMessage({ error, success }: FormMessageProps) {
  if (error) {
    return (
      <p role="alert" className="rounded-field bg-clay/10 px-4 py-3 text-sm text-clay-dark">
        {error}
      </p>
    );
  }
  if (success) {
    return (
      <p role="status" className="rounded-field bg-sage/10 px-4 py-3 text-sm text-sage">
        {success}
      </p>
    );
  }
  return null;
}
