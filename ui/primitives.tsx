import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CircleHelp, Info, X } from "lucide-react";
import type { ReactNode } from "react";

export function Help({
  text,
  label,
  question = false,
}: {
  text: string;
  label: string;
  question?: boolean;
}) {
  const [rect, setRect] = useState<DOMRect>();
  const id = useId();
  const ref = useRef<HTMLButtonElement>(null);
  const open = () => setRect(ref.current?.getBoundingClientRect());
  const close = () => setRect(undefined);
  useEffect(() => {
    if (!rect) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", escape);
    };
  }, [rect]);
  const Icon = question ? CircleHelp : Info;
  return (
    <>
      <button
        ref={ref}
        type="button"
        className="info"
        onFocus={open}
        onBlur={close}
        onMouseEnter={open}
        onMouseLeave={close}
        onClick={open}
        aria-label={"About " + label}
        aria-describedby={rect ? id : undefined}
      >
        <Icon size={14} />
      </button>
      {rect &&
        createPortal(
          <div
            role="tooltip"
            id={id}
            className="tip"
            style={{
              left: Math.max(10, Math.min(window.innerWidth - 270, rect.x - 110)),
              ...(rect.top < 155
                ? { top: rect.bottom + 7 }
                : { bottom: window.innerHeight - rect.top + 7 }),
            }}
          >
            {text}
          </div>,
          ref.current?.closest("dialog") ?? document.body,
        )}
    </>
  );
}
/** Sets a figure in the figure face and any unit or words after it in the text face. */
export function Figure({ text }: { text: string }) {
  const words = text.match(/^(.*\d\S*)?\s?([A-Za-z][A-Za-z ]*)$/);
  if (!words || (words[1] === undefined && /\d/.test(text))) return text;
  return (
    <>
      {words[1]}
      {words[1] && " "}
      <span className="unit">{words[2]}</span>
    </>
  );
}
export function Dialog({
  title,
  children,
  close,
  wide = false,
  className = "",
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
  className?: string;
}) {
  const d = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = d.current!;
    const initial = document.activeElement as HTMLElement | null;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => {
      dialog.close();
      initial?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      className={(wide ? "wide " : "") + className}
      ref={d}
      aria-labelledby={id}
      onCancel={close}
      onClick={(e) => {
        if (e.target === d.current) close();
      }}
    >
      <div className="dialog-inner">
        <div className="dialog-head">
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={close}>
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function useOutside<T extends HTMLElement>(active: boolean, close: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!active) return;
    const dismiss = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", esc);
    };
  }, [active, close]);
  return ref;
}
