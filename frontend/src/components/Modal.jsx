import { useEffect, useId, useRef } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Dialog modal yang aksesibel: role="dialog", Esc untuk menutup,
 * fokus berpindah ke dalam dialog dan kembali ke pemicu saat ditutup.
 */
export default function Modal({ title, onClose, children, labelledNote }) {
  const titleId = useId();
  const boxRef = useRef(null);

  useEffect(() => {
    const previous = document.activeElement;
    const box = boxRef.current;
    const first = box?.querySelector("input:not([type=hidden]), select, textarea") || box?.querySelector(FOCUSABLE);
    first?.focus();

    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !box) return;
      const items = [...box.querySelectorAll(FOCUSABLE)];
      if (items.length === 0) return;
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (previous instanceof HTMLElement) previous.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className="fixed inset-0 z-40 flex overflow-y-auto bg-ink/50 p-3 min-[561px]:p-5"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="card card-white pop m-auto grid w-full max-w-[440px] gap-1"
      >
        <h2 id={titleId} className="mb-1.5 text-[21px]">
          {title}
        </h2>
        {labelledNote && <p className="note mb-3">{labelledNote}</p>}
        {children}
      </div>
    </div>
  );
}

export function ModalActions({ children }) {
  return <div className="mt-2 flex flex-wrap justify-end gap-2.5">{children}</div>;
}
