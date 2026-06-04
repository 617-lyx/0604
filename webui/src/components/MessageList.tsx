import { useEffect, useRef } from 'react';
import type { MessageWithId } from '../types';
import { MessageItem } from './MessageItem';

interface Props {
  messages: MessageWithId[];
  myCallsign: string;
}

export function MessageList({ messages, myCallsign }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [messages]);

  return (
    <div className="msg-list" ref={ref} role="feed" aria-label="Chat messages">
      {messages.length === 0 && (
        <p className="msg-list__empty">no messages yet<br />be the first</p>
      )}
      {messages.map(m => (
        <MessageItem key={m._id} msg={m} isOwn={m.callsign === myCallsign} />
      ))}
    </div>
  );
}
