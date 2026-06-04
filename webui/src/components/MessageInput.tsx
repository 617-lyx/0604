import { useState, useRef } from 'react';

const MAX = 1000;

interface Props {
  onSend: (text: string) => void;
  disabled: boolean;
}

export function MessageInput({ onSend, disabled }: Props) {
  const [text, setText] = useState('');
  const taRef = useRef<HTMLTextAreaElement>(null);

  const resize = () => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 92) + 'px';
  };

  const doSend = () => {
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setText('');
    if (taRef.current) {
      taRef.current.style.height = 'auto';
      taRef.current.focus();
    }
  };

  const onChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value.slice(0, MAX));
    resize();
  };

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doSend(); }
  };

  return (
    <div className="input-bar">
      <div className="input-bar__inner">
        <textarea
          ref={taRef}
          className="input-bar__textarea"
          placeholder="type a message… (Enter to send)"
          value={text}
          onChange={onChange}
          onKeyDown={onKey}
          disabled={disabled}
          rows={1}
          aria-label="Message"
          maxLength={MAX}
        />
        <div className="input-bar__right">
          {text.length > 900 && (
            <span className="input-bar__counter">{MAX - text.length}</span>
          )}
          <button
            className="input-bar__send"
            onClick={doSend}
            disabled={!text.trim() || disabled}
            aria-label="Send message"
            title="Send (Enter)"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <line x1="22" y1="2" x2="11" y2="13" />
              <polygon points="22 2 15 22 11 13 2 9 22 2" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
