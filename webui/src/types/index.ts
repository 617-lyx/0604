export interface ChatMessage {
  type: 'message';
  callsign: string;
  text: string;
  timestamp: string;
}

export interface SystemEvent {
  type: 'system';
  event: 'user_joined' | 'user_left';
  callsign: string;
  timestamp: string;
}

export type ServerMessage = ChatMessage | SystemEvent;

export interface SendMessagePayload {
  action: 'sendMessage';
  text: string;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'reconnecting';

export type MessageWithId = ServerMessage & { _id: number };
