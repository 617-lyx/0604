import { useState, useEffect, useRef, useCallback } from 'react';
import type { ServerMessage, ConnectionStatus, MessageWithId } from '../types';

let _id = 0;
const uid = () => ++_id;

const BACKOFF_MS = [2000, 4000, 8000, 16000, 30000];
const MAX_RETRIES = 5;

interface UseWebSocketReturn {
  messages: MessageWithId[];
  status: ConnectionStatus;
  onlineCount: number;
  sendMessage: (text: string) => void;
  reconnect: () => void;
}

export function useWebSocket(endpoint: string, callsign: string): UseWebSocketReturn {
  const [messages, setMessages] = useState<MessageWithId[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [onlineCount, setOnlineCount] = useState(1);

  const wsRef = useRef<WebSocket | null>(null);
  const retriesRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectRef = useRef<() => void>(() => undefined);
  const isFirstRef = useRef(true);

  const addMessage = useCallback((msg: ServerMessage) => {
    const full: MessageWithId = { ...msg, _id: uid() };
    setMessages(prev => [...prev, full]);
    if (msg.type === 'system') {
      if (msg.event === 'user_joined') setOnlineCount(n => n + 1);
      if (msg.event === 'user_left')   setOnlineCount(n => Math.max(1, n - 1));
    }
  }, []);

  const connect = useCallback(() => {
    if (!callsign || !endpoint) return;

    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
    }

    setStatus('connecting');
    const ws = new WebSocket(`${endpoint}?callsign=${encodeURIComponent(callsign)}`);
    wsRef.current = ws;

    ws.onopen = () => {
      setStatus('connected');
      retriesRef.current = 0;
      if (isFirstRef.current) {
        isFirstRef.current = false;
        addMessage({
          type: 'system',
          event: 'user_joined',
          callsign,
          timestamp: new Date().toISOString(),
        });
      }
    };

    ws.onmessage = (e: MessageEvent<string>) => {
      try {
        addMessage(JSON.parse(e.data) as ServerMessage);
      } catch {
        console.error('Failed to parse WS message', e.data);
      }
    };

    ws.onclose = () => {
      if (retriesRef.current < MAX_RETRIES) {
        const delay = BACKOFF_MS[Math.min(retriesRef.current, BACKOFF_MS.length - 1)];
        retriesRef.current += 1;
        setStatus('reconnecting');
        timerRef.current = setTimeout(() => connectRef.current(), delay);
      } else {
        setStatus('disconnected');
      }
    };

    ws.onerror = () => {
      console.error('WebSocket error');
    };
  }, [callsign, endpoint, addMessage]);

  // Keep ref in sync so onclose handler always calls the latest version
  connectRef.current = connect;

  const reconnect = useCallback(() => {
    retriesRef.current = 0;
    if (timerRef.current) clearTimeout(timerRef.current);
    connectRef.current();
  }, []);

  const sendMessage = useCallback((text: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action: 'sendMessage', text }));
    }
  }, []);

  useEffect(() => {
    if (!callsign) return;
    connect();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  // connect is stable while callsign doesn't change; callsign is set once post-join
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callsign]);

  return { messages, status, onlineCount, sendMessage, reconnect };
}
