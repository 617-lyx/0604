import type { MessageWithId } from '../types';

const fmt = (ts: string) =>
  new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

interface Props {
  msg: MessageWithId;
  isOwn: boolean;
}

export function MessageItem({ msg, isOwn }: Props) {
  if (msg.type === 'system') {
    const verb = msg.event === 'user_joined' ? 'joined' : 'left';
    return (
      <div className="msg msg--system" role="log">
        <span className="msg__sys-text">— {msg.callsign} {verb} —</span>
        <span className="msg__time">{fmt(msg.timestamp)}</span>
      </div>
    );
  }

  return (
    <div className={`msg msg--chat ${isOwn ? 'msg--own' : 'msg--other'}`} role="log">
      {!isOwn && <span className="msg__callsign">{msg.callsign}</span>}
      <div className="msg__bubble">
        <span className="msg__text">{msg.text}</span>
        <span className="msg__time">{fmt(msg.timestamp)}</span>
      </div>
    </div>
  );
}
