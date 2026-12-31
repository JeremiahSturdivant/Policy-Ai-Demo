import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CircleHelp, Info, X } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";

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
  const tip = useRef<HTMLDivElement>(null);
  const leaveTimer = useRef<number>(undefined);
  const cancelLeave = () => window.clearTimeout(leaveTimer.current);
  const open = () => {
    cancelLeave();
    setRect(ref.current?.getBoundingClientRect());
  };
  const close = () => {
    cancelLeave();
    setRect(undefined);
  };
  const contains = (target: EventTarget | null) =>
    target instanceof Node && (ref.current?.contains(target) || tip.current?.contains(target));
  const leave = (event: MouseEvent) => {
    // Allow diagonal pointer travel from the small trigger to either edge of the tip.
    if (!contains(event.relatedTarget) && document.activeElement !== ref.current)
      leaveTimer.current = window.setTimeout(close, 250);
  };
  useEffect(() => {
    if (!rect) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    };
    const dismissOutside = (e: Event) => {
      if (!contains(e.target)) close();
    };
    window.addEventListener("pointerdown", dismissOutside, true);
    window.addEventListener("scroll", dismissOutside, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", escape);
    return () => {
      cancelLeave();
      window.removeEventListener("pointerdown", dismissOutside, true);
      window.removeEventListener("scroll", dismissOutside, true);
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
        onBlur={() => {
          if (!tip.current?.matches(":hover")) close();
        }}
        onMouseEnter={open}
        onMouseLeave={leave}
        onClick={open}
        aria-label={"About " + label}
        aria-describedby={rect ? id : undefined}
      >
        <Icon size={14} />
      </button>
      {rect &&
        createPortal(
          <div
            ref={tip}
            role="tooltip"
            id={id}
            className="tip"
            onMouseEnter={cancelLeave}
            onMouseLeave={leave}
            style={{
              left: Math.max(10, Math.min(window.innerWidth - 270, rect.x - 110)),
              ...(rect.top < window.innerHeight - rect.bottom
                ? { top: rect.bottom, maxHeight: window.innerHeight - rect.bottom }
                : { bottom: window.innerHeight - rect.top, maxHeight: rect.top }),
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
