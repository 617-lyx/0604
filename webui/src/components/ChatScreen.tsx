import type { ConnectionStatus, MessageWithId } from '../types';
import { StatusIndicator } from './StatusIndicator';
import { MessageList } from './MessageList';
import { MessageInput } from './MessageInput';

interface Props {
  callsign: string;
  messages: MessageWithId[];
  status: ConnectionStatus;
  onlineCount: number;
  onSend: (text: string) => void;
  onReconnect: () => void;
}

export function ChatScreen({ callsign, messages, status, onlineCount, onSend, onReconnect }: Props) {
  const showBanner = status === 'disconnected';

  return (
    <div className="chat">
      <header className="chat__header">
        <div className="chat__logo">
          <span className="chat__mark">▸</span>
          <span className="chat__name">RELAY</span>
        </div>
        <span className="chat__as">as&nbsp;<em>{callsign}</em></span>
        <span className="chat__online">{onlineCount} online</span>
        <StatusIndicator status={status} />
      </header>

      {showBanner && (
        <div className="reconnect-banner" role="alert">
          <span className="reconnect-banner__text">connection lost · attempting to reconnect…</span>
          <button className="reconnect-banner__btn" onClick={onReconnect}>RECONNECT</button>
        </div>
      )}

      <MessageList messages={messages} myCallsign={callsign} />
      <MessageInput onSend={onSend} disabled={status === 'disconnected'} />
    </div>
  );
}
