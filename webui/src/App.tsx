import { useState, useEffect, useRef } from 'react';
import { JoinScreen } from './components/JoinScreen';
import { ChatScreen } from './components/ChatScreen';
import { useWebSocket } from './hooks/useWebSocket';
import { WS_ENDPOINT } from './config';

export function App() {
  const [screen, setScreen] = useState<'join' | 'chat'>('join');
  const [callsign, setCallsign] = useState('');
  const [fading, setFading] = useState(false);
  const hasTransitioned = useRef(false);

  const { messages, status, onlineCount, sendMessage, reconnect } = useWebSocket(WS_ENDPOINT, callsign);

  // Transition to chat on first successful connection
  useEffect(() => {
    if (status === 'connected' && !hasTransitioned.current) {
      hasTransitioned.current = true;
      setFading(true);
      const t = setTimeout(() => {
        setScreen('chat');
        setFading(false);
      }, 220);
      return () => clearTimeout(t);
    }
  }, [status]);

  const handleJoin = (cs: string) => {
    setCallsign(cs);
    // useWebSocket will start connecting once callsign is non-empty
  };

  return (
    <div className={`fade-wrap${fading ? ' fade-wrap--out' : ''}`}>
      {screen === 'join' ? (
        <JoinScreen onJoin={handleJoin} loading={status === 'connecting'} />
      ) : (
        <ChatScreen
          callsign={callsign}
          messages={messages}
          status={status}
          onlineCount={onlineCount}
          onSend={sendMessage}
          onReconnect={reconnect}
        />
      )}
    </div>
  );
}
