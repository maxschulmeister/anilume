import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { parseHex } from "@/lib/hex";

/**
 * A field of the color in work: a label at the left and the value at the right.
 * The typed text applies on Enter and when the field loses the focus. A bad text shows the message of `commit`.
 * Without a typed text, the field shows the value. A typed text ends when another control changes `source`.
 */
export function ValueField({
  label,
  value,
  quiet,
  placeholder,
  commit,
  isName,
  source,
}: {
  label: string;
  value: string;
  quiet?: boolean;
  placeholder?: string;
  /** Applies the text. Returns a message when the text is not valid. */
  commit: (text: string) => string | undefined;
  /** The name of the color in work: no frame, and the label is only for a screen reader. */
  isName?: boolean;
  /** What the value comes from, when the same text can be more than one value. Default: the value. */
  source?: unknown;
}) {
  const id = useId();
  /** The text that the user typed and that is not applied, and its message. */
  const [draft, setDraft] = useState<{ readonly text: string; readonly message?: string }>();
  // Another control changed the value: the typed text ends. (State that follows a prop, without an effect.)
  const from = source ?? value;
  const [seen, setSeen] = useState(from);
  if (seen !== from) {
    setSeen(from);
    setDraft(undefined);
  }
  const text = draft?.text ?? value;
  const message = draft?.message;
  const apply = () => {
    if (!draft || draft.text === value) return setDraft(undefined);
    const problem = commit(draft.text);
    setDraft(problem === undefined ? undefined : { ...draft, message: problem });
  };
  const input = (
    <input
      id={id}
      className={isName ? "nm-in" : undefined}
      value={text}
      placeholder={placeholder}
      spellCheck={false}
      autoComplete="off"
      aria-invalid={message !== undefined}
      aria-describedby={message ? `${id}-error` : undefined}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setDraft({ ...draft, text: event.target.value })}
      onBlur={apply}
      onKeyDown={(event) => {
        if (event.key === "Enter") apply();
        // Escape resets a typed text. With nothing to reset, Escape goes on and closes the band.
        if (event.key === "Escape" && draft) {
          event.preventDefault();
          setDraft(undefined);
        }
      }}
    />
  );
  // The message is below the field: in a popover it is in the flow, in the band (rows of a fixed height) it is a bubble.
  const error = message && (
    <span id={`${id}-error`} role="alert" className="err">
      {message}
    </span>
  );
  if (isName)
    return (
      <div className="nm-field">
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        {input}
        {error}
      </div>
    );
  return (
    <div className="vf">
      <div className={`in${quiet && !draft ? " quiet" : ""}`} data-invalid={message !== undefined}>
        <label htmlFor={id}>{label}</label>
        {input}
      </div>
      {error}
    </div>
  );
}

/** The color of a row: the color of the user is outlined, an automatic color is quiet. A typed hex value makes the color exact. */
export function ColorField({ hex, exact, readOnly, label, onColor }: { hex: string | undefined; exact: boolean; readOnly: boolean; label: string; onColor: (hex: string) => void }) {
  const [text, setText] = useState(hex ?? "");
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(hex ?? "");
  }, [hex]);
  const swatch = <span className="sw" style={{ background: hex }} />;
  if (readOnly)
    return (
      <div className="field quiet ro" aria-label={label}>
        {swatch}
        <code>{hex}</code>
      </div>
    );
  return (
    <div className={`field ${exact ? "exact" : "quiet"}`}>
      <span className="pick">
        {swatch}
        <input type="color" aria-label={`${label}: pick a color`} value={hex ?? "#000000"} onChange={(event) => onColor(event.target.value)} />
      </span>
      <input
        type="text"
        aria-label={label}
        value={text}
        spellCheck={false}
        autoComplete="off"
        onFocus={(event) => {
          focused.current = true;
          event.target.select();
        }}
        onChange={(event) => {
          setText(event.target.value);
          const value = parseHex(event.target.value, false);
          if (value && value !== hex) onColor(value);
        }}
        onBlur={() => {
          focused.current = false;
          const value = parseHex(text, true);
          if (value && value !== hex) onColor(value);
          else setText(hex ?? "");
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            const value = parseHex(text, true);
            if (value && value !== hex) onColor(value);
          }
        }}
      />
    </div>
  );
}

/** A cell of the band that spans columns of the categories. Below 640 px of table width it spans all of them (styles/screen.css). */
export function Span({ from, to, children }: { from: number; to: number; children: ReactNode }) {
  return (
    <div className="span" style={{ "--from": from, "--to": to + 1 } as CSSProperties}>
      {children}
    </div>
  );
}
