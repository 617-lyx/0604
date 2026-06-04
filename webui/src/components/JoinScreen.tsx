import { useState, useEffect, useRef } from 'react';

const CALLSIGN_RE = /^[a-zA-Z0-9_]{1,20}$/;

interface Props {
  onJoin: (callsign: string) => void;
  loading: boolean;
}

export function JoinScreen({ onJoin, loading }: Props) {
  const [val, setVal] = useState('');
  const [err, setErr] = useState('');
  const inRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inRef.current?.focus(); }, []);

  const validate = (v: string) => {
    if (!v.trim()) return 'callsign cannot be empty';
    if (!CALLSIGN_RE.test(v)) return 'letters, numbers and underscore only · max 20 chars';
    return '';
  };

  const submit = () => {
    const e = validate(val);
    if (e) { setErr(e); return; }
    setErr('');
    onJoin(val);
  };

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setVal(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20));
    if (err) setErr('');
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') submit();
  };

  return (
    <div className="join">
      <div className="join__card">
        <div className="join__logo">
          <span className="join__mark">▸</span>
          <span className="join__name">RELAY</span>
          <span className="join__cursor" aria-hidden="true">█</span>
        </div>
        <p className="join__tagline">anonymous · ephemeral · realtime</p>
        <div className="join__divider" />

        <label className="join__label" htmlFor="cs-input">Callsign</label>
        <div className={`join__input-wrap${err ? ' join__input-wrap--err' : ''}`}>
          <input
            ref={inRef}
            id="cs-input"
            className="join__input"
            type="text"
            placeholder="e.g. Ghost42"
            value={val}
            onChange={onChange}
            onKeyDown={onKey}
            disabled={loading}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-describedby="cs-sub"
          />
        </div>
        <p
          id="cs-sub"
          className={`join__sub ${err ? 'join__error' : 'join__hint'}`}
          role={err ? 'alert' : undefined}
        >
          {err || '1–20 chars · letters / numbers / underscore'}
        </p>

        <button className="join__btn" onClick={submit} disabled={loading} aria-busy={loading}>
          {loading
            ? <><span className="join__spinner" aria-hidden="true" />CONNECTING…</>
            : 'JOIN RELAY'
          }
        </button>
      </div>
    </div>
  );
}
