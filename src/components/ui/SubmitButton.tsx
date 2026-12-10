"use client";
import { useFormStatus } from "react-dom";
import { cn } from "@/lib/cn";

/** Tombol submit untuk form server action: terkunci selama diproses, opsional minta konfirmasi. */
export function SubmitButton({
  confirm,
  className,
  disabled,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { confirm?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      {...props}
      disabled={pending || disabled}
      aria-busy={pending}
      onClick={confirm ? (e) => { if (!window.confirm(confirm)) e.preventDefault(); } : undefined}
      className={cn(className, "disabled:cursor-not-allowed disabled:opacity-60")}
    >
      {pending ? "Memproses…" : children}
    </button>
  );
}
