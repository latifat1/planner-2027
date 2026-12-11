type FormMessageProps = {
  error?: string;
  success?: string;
};

export function FormMessage({ error, success }: FormMessageProps) {
  if (error) {
    return (
      <p role="alert" className="rounded-field bg-accent/10 px-4 py-3 text-sm text-accent-text">
        {error}
      </p>
    );
  }
  if (success) {
    return (
      <p role="status" className="rounded-field bg-success/10 px-4 py-3 text-sm text-success">
        {success}
      </p>
    );
  }
  return null;
}
