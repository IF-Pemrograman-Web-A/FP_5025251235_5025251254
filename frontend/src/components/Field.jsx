import { useId } from "react";

/**
 * Pasangan label + input yang terhubung (htmlFor/id) dan menampilkan
 * pesan error dari validasi API. `children` adalah fungsi (props) => elemen input.
 */
export default function Field({ label, error, hint, className = "", children }) {
  const id = useId();
  const errId = `${id}-err`;
  const hintId = `${id}-hint`;
  const describedBy = [error ? errId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className={`field ${className}`}>
      <label htmlFor={id}>{label}</label>
      {children({ id, "aria-invalid": error ? "true" : undefined, "aria-describedby": describedBy, className: "input" })}
      {hint && !error && (
        <span id={hintId} className="note">
          {hint}
        </span>
      )}
      {error && (
        <span id={errId} className="field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
